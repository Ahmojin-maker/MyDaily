import ExpoModulesCore
import Foundation
import UIKit
import UniformTypeIdentifiers

public class MyDailyFolderModule: Module {
  private var folderPicker: FolderPickerSession?
  private let fileQueue = DispatchQueue(label: "mydaily.folder.io", qos: .userInitiated, attributes: .concurrent)

  public func definition() -> ModuleDefinition {
    Name("MyDailyFolder")
    Constant("pickerRevision") { 3 }
    AsyncFunction("pickAsync") { (promise: Promise) in
      guard self.folderPicker == nil else {
        promise.reject(self.failure("文件夹选择器已打开，请先完成或取消"))
        return
      }
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.reject(self.failure("暂时无法打开文件夹选择器，请关闭设置后重试"))
        return
      }
      let session = FolderPickerSession(promise: promise) { [weak self] in self?.folderPicker = nil }
      self.folderPicker = session
      session.present(from: presenter)
    }.runOnQueue(.main)

    AsyncFunction("bookmarkAsync") { (uri: URL) -> String in
      let access = uri.startAccessingSecurityScopedResource()
      defer { if access { uri.stopAccessingSecurityScopedResource() } }
      return try uri.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil).base64EncodedString()
    }
    .runOnQueue(self.fileQueue)
    AsyncFunction("resolveAsync") { (bookmark: String) -> String in
      guard let data = Data(base64Encoded: bookmark) else { throw self.failure("目录授权无效，请重新选择文件夹") }
      var stale = false
      let url = try URL(resolvingBookmarkData: data, bookmarkDataIsStale: &stale)
      guard !stale else { throw self.failure("目录授权已过期，请重新选择文件夹") }
      // Subsequent I/O resolves and scopes the bookmark on every operation.
      return url.absoluteString
    }
    .runOnQueue(self.fileQueue)
    AsyncFunction("readAsync") { (bookmark: String, name: String) -> String? in
      try self.withFolder(bookmark) { folder in
        let file = try self.child(folder, name)
        // A new folder has no manifest yet; do not coordinate a read of a missing file.
        guard FileManager.default.fileExists(atPath: file.path) else { return nil }
        var result: Result<String?, Error> = .success(nil)
        var error: NSError?
        NSFileCoordinator().coordinate(readingItemAt: file, options: [], error: &error) { url in
          result = Result { FileManager.default.fileExists(atPath: url.path) ? try String(contentsOf: url, encoding: .utf8) : nil }
        }
        if let error { throw error }
        return try result.get()
      }
    }
    .runOnQueue(self.fileQueue)
    AsyncFunction("listAsync") { (bookmark: String) -> [String] in
      try self.withFolder(bookmark) { folder in
        var result: Result<[String], Error> = .success([])
        var error: NSError?
        NSFileCoordinator().coordinate(readingItemAt: folder, options: [], error: &error) { url in
          result = Result { try FileManager.default.contentsOfDirectory(atPath: url.path) }
        }
        if let error { throw error }
        return try result.get()
      }
    }
    .runOnQueue(self.fileQueue)
    AsyncFunction("writeAsync") { (bookmark: String, name: String, content: String) in
      try self.withFolder(bookmark) { folder in
        let file = try self.child(folder, name)
        var result: Result<Void, Error> = .success(())
        var error: NSError?
        NSFileCoordinator().coordinate(writingItemAt: file, options: FileManager.default.fileExists(atPath: file.path) ? .forReplacing : [], error: &error) { url in
          result = Result { try content.write(to: url, atomically: true, encoding: .utf8) }
        }
        if let error { throw error }
        try result.get()
      }
    }.runOnQueue(self.fileQueue)
  }
  private func failure(_ message: String) -> NSError { NSError(domain: "MyDailyFolder", code: 1, userInfo: [NSLocalizedDescriptionKey: message]) }
  private func child(_ folder: URL, _ name: String) throws -> URL {
    guard name.range(of: "^[a-zA-Z0-9._-]+$", options: .regularExpression) != nil, name != ".", name != ".." else { throw failure("文件名称无效") }
    return folder.appendingPathComponent(name)
  }
  private func withFolder<T>(_ bookmark: String, work: (URL) throws -> T) throws -> T {
    guard let data = Data(base64Encoded: bookmark) else { throw failure("目录授权无效") }
    var stale = false
    let folder = try URL(resolvingBookmarkData: data, bookmarkDataIsStale: &stale)
    guard !stale, folder.startAccessingSecurityScopedResource() else { throw failure("请重新授权同步文件夹") }
    defer { folder.stopAccessingSecurityScopedResource() }
    return try work(folder)
  }
}


// UIKit keeps the delegate weak. Retain the session until dismissal and bookmark creation finish.
private final class FolderPickerSession: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private let promise: Promise
  private let completed: () -> Void
  private var finishing = false
  private var settled = false
  init(promise: Promise, completed: @escaping () -> Void) {
    self.promise = promise
    self.completed = completed
  }
  private var pickerWindow: UIWindow?
  private weak var previousWindow: UIWindow?

  func present(from presenter: UIViewController) {
    guard let scene = presenter.view.window?.windowScene else {
      fail("无法取得当前窗口，请关闭设置后重试")
      return
    }
    // Present outside RCTModalHostViewController. Its presentation lifecycle must not
    // own the document picker or intercept the provider's dismissal transition.
    previousWindow = scene.windows.first(where: { $0.isKeyWindow })
    let window = UIWindow(windowScene: scene)
    window.windowLevel = UIWindow.Level(rawValue: UIWindow.Level.normal.rawValue + 1)
    let host = UIViewController()
    host.view.backgroundColor = .systemBackground
    window.rootViewController = host
    pickerWindow = window
    window.makeKeyAndVisible()
    let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder], asCopy: false)
    picker.delegate = self
    picker.allowsMultipleSelection = false
    picker.shouldShowFileExtensions = true
    picker.modalPresentationStyle = .fullScreen
    host.present(picker, animated: true)
    picker.presentationController?.delegate = self
  }
  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard !finishing else { return }
    finishing = true
    guard let url = urls.first else {
      self.close(controller) { self.fail("未返回文件夹，请重试") }
      return
    }
    // Even startAccessingSecurityScopedResource may consult a file provider. Do not
    // perform any provider work on the main thread while its Open button is active.
    self.close(controller) {
      DispatchQueue.main.asyncAfter(deadline: .now() + 20) {
        if !self.settled { self.fail("文件夹授权响应超时，请检查网络与 iCloud 云盘后重试") }
      }
      DispatchQueue.global(qos: .userInitiated).async {
        let result = Result { () throws -> String in
          let access = url.startAccessingSecurityScopedResource()
          // Sandbox-local folders legitimately return false: read/write will check
          // real access. A false return alone does not prove authorization failure.
          defer { if access { url.stopAccessingSecurityScopedResource() } }
          return try url.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil).base64EncodedString()
        }
        DispatchQueue.main.async {
          guard !self.settled else { return }
          switch result {
          case .success(let bookmark):
            self.settled = true
            self.promise.resolve(["uri": url.absoluteString, "bookmark": bookmark])
            self.completed()
          case .failure(let error):
            self.fail("无法保存文件夹授权：" + error.localizedDescription)
          }
        }
      }
    }
  }
  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    guard !finishing else { return }
    finishing = true
    self.close(controller) { self.fail("已取消文件夹选择") }
  }
  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    if !finishing { finishing = true; fail("已取消文件夹选择") }
  }
  private func close(_ controller: UIViewController, completion: @escaping () -> Void) {
    // Some providers have already dismissed their picker before delivering the selection.
    // A second dismiss in that state need not invoke its completion handler.
    var called = false
    let once = {
      guard !called else { return }
      called = true
      self.releaseWindow()
      completion()
    }
    guard controller.presentingViewController != nil else { once(); return }
    if controller.isBeingDismissed, let transition = controller.transitionCoordinator {
      transition.animate(alongsideTransition: nil) { _ in once() }
    } else {
      controller.dismiss(animated: true, completion: once)
    }
    // Never strand the authorization promise on a missing transition callback.
    DispatchQueue.main.asyncAfter(deadline: .now() + 1, execute: once)
  }
  private func releaseWindow() {
    pickerWindow?.isHidden = true
    pickerWindow?.rootViewController = nil
    pickerWindow = nil
    if previousWindow?.windowScene?.activationState == .foregroundActive {
      previousWindow?.makeKey()
    }
    previousWindow = nil
  }
  private func fail(_ message: String) {
    guard !settled else { return }
    settled = true
    releaseWindow()
    promise.reject(NSError(domain: "MyDailyFolder", code: 2, userInfo: [NSLocalizedDescriptionKey: message]))
    completed()
  }
}
