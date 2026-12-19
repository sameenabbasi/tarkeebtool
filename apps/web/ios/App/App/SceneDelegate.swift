import Capacitor
import UIKit

// SwiftUI owns the window and delivers URLs through the modifiers in App.swift.
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    static let openURL: (URL) -> Void = { url in
        SceneDelegateProxy.shared.handle(openURL: url)
    }

    static let continueActivity: (NSUserActivity) -> Void = { activity in
        SceneDelegateProxy.shared.handle(userActivity: activity)
    }
}
