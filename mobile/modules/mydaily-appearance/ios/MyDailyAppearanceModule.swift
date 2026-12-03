import ExpoModulesCore
import UIKit

public class MyDailyAppearanceModule: Module {
  private var changing = false

  public func definition() -> ModuleDefinition {
    Name("MyDailyAppearance")

    AsyncFunction("getIconAsync") { () -> [String: Any] in
      return ["supported": UIApplication.shared.supportsAlternateIcons,
              "name": UIApplication.shared.alternateIconName ?? "default"]
    }.runOnQueue(.main)

    AsyncFunction("setIconAsync") { (name: String, promise: Promise) in
      let app = UIApplication.shared
      let allowed = (Bundle.main.infoDictionary?["CFBundleIcons"] as? [String: Any])?["CFBundleAlternateIcons"] as? [String: Any] ?? [:]
      guard name == "default" || allowed[name] != nil else {
        promise.reject("ERR_UNKNOWN_ICON", "安装包中没有这个图标，请覆盖安装新版后重试")
        return
      }
      guard app.supportsAlternateIcons, app.applicationState == .active else {
        promise.reject("ERR_ICON_UNAVAILABLE", "请在支持图标切换的设备上打开 MyDaily 后重试")
        return
      }
      guard !self.changing else {
        promise.reject("ERR_ICON_BUSY", "正在切换图标，请稍候")
        return
      }
      let alternate: String? = name == "default" ? nil : name
      if app.alternateIconName == alternate {
        promise.resolve(name)
        return
      }
      self.changing = true
      app.setAlternateIconName(alternate) { error in
        DispatchQueue.main.async {
          self.changing = false
          if let error = error {
            promise.reject("ERR_ICON_CHANGE", error.localizedDescription)
          } else {
            promise.resolve(app.alternateIconName ?? "default")
          }
        }
      }
    }.runOnQueue(.main)
  }
}
