import ExpoModulesCore
import Foundation

public class MyDailyFolderModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MyDailyFolder")
    AsyncFunction("bookmarkAsync") { (uri: URL) -> String in
      let access = uri.startAccessingSecurityScopedResource()
      defer { if access { uri.stopAccessingSecurityScopedResource() } }
      return try uri.bookmarkData(options: .minimalBookmark, includingResourceValuesForKeys: nil, relativeTo: nil).base64EncodedString()
    }
    AsyncFunction("resolveAsync") { (bookmark: String) -> String in
      guard let data = Data(base64Encoded: bookmark) else { throw self.failure("目录授权无效，请重新选择文件夹") }
      var stale = false
      let url = try URL(resolvingBookmarkData: data, bookmarkDataIsStale: &stale)
      guard !stale else { throw self.failure("目录授权已过期，请重新选择文件夹") }
      // Subsequent I/O resolves and scopes the bookmark on every operation.
      return url.absoluteString
    }
    AsyncFunction("readAsync") { (bookmark: String, name: String) -> String? in
      try self.withFolder(bookmark) { folder in
        let file = try self.child(folder, name)
        var result: Result<String?, Error> = .success(nil)
        var error: NSError?
        NSFileCoordinator().coordinate(readingItemAt: file, options: [], error: &error) { url in
          result = Result { FileManager.default.fileExists(atPath: url.path) ? try String(contentsOf: url, encoding: .utf8) : nil }
        }
        if let error { throw error }
        return try result.get()
      }
    }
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
    AsyncFunction("writeAsync") { (bookmark: String, name: String, content: String) in
      try self.withFolder(bookmark) { folder in
        let file = try self.child(folder, name)
        var result: Result<Void, Error> = .success(())
        var error: NSError?
        NSFileCoordinator().coordinate(writingItemAt: file, options: .forReplacing, error: &error) { url in
          result = Result { try content.write(to: url, atomically: true, encoding: .utf8) }
        }
        if let error { throw error }
        try result.get()
      }
    }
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
