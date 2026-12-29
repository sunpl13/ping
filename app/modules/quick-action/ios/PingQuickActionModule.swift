// 홈 화면 빠른 실행(앱 아이콘 길게 누르기)을 받아 두었다가 JS가 꺼내 가게 한다.
// 항목 자체는 Info.plist의 UIApplicationShortcutItems(plugins/withQuickAction.js)에 정적으로 있다.
//
// SDK 58은 Scene 생명주기를 쓴다. 앱이 꺼진 상태에서 빠른 실행으로 켜지면 ExpoAppSceneDelegate가
// connectionOptions.shortcutItem을 application(_:performActionFor:)로 넘기는데, 이때는 JS가 아직 없다.
// 그래서 이벤트만 보내지 않고 값을 받아 두고, JS가 준비되면 takePending()으로 꺼낸다.

import ExpoModulesCore
import UIKit

private let quickActionNotification = Notification.Name("PingQuickActionReceived")

/// 아직 JS가 꺼내 가지 않은 빠른 실행의 type. 마지막 하나만 기억한다.
enum PendingQuickAction {
  private static let lock = NSLock()
  nonisolated(unsafe) private static var value: String?

  static func put(_ type: String) {
    lock.lock()
    value = type
    lock.unlock()
  }

  static func take() -> String? {
    lock.lock()
    defer { lock.unlock() }
    let v = value
    value = nil
    return v
  }
}

public class PingQuickActionAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    PendingQuickAction.put(shortcutItem.type)
    NotificationCenter.default.post(name: quickActionNotification, object: nil)
    completionHandler(true)
  }
}

public class PingQuickActionModule: Module {
  private var observer: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("PingQuickAction")

    Events("onQuickAction")

    AsyncFunction("takePending") { () -> String? in
      return PendingQuickAction.take()
    }

    OnStartObserving { [weak self] in
      guard let self else { return }
      self.observer = NotificationCenter.default.addObserver(
        forName: quickActionNotification,
        object: nil,
        queue: .main
      ) { [weak self] _ in
        self?.sendEvent("onQuickAction", [:])
      }
    }

    OnStopObserving {
      if let observer = self.observer {
        NotificationCenter.default.removeObserver(observer)
        self.observer = nil
      }
    }
  }
}
