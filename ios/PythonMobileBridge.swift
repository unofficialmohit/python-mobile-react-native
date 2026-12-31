import Foundation

/// What the Objective-C module needs from the Swift API of python-mobile, whose files are compiled together with this
/// one.
@objc public final class PythonMobileBridge: NSObject {
  /// The file in the folder `python` of this library.
  private static let module = "python_mobile_react_native"

  @objc public static func start(
    environment: [String: String], completion: @escaping @Sendable ((any Error)?) -> Void
  ) {
    Task {
      do {
        try await Python.shared.start(PythonConfiguration(environment: environment))
        completion(nil)
      } catch {
        completion(error)
      }
    }
  }

  @objc public static func send(
    request: String, completion: @escaping @Sendable (String?, (any Error)?) -> Void
  ) {
    Task {
      do {
        completion(try await Python.shared.call(module, "answer", request).stringValue, nil)
      } catch {
        completion(nil, error)
      }
    }
  }
}
