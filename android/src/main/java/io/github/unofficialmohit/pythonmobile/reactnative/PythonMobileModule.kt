package io.github.unofficialmohit.pythonmobile.reactnative

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import io.github.unofficialmohit.pythonmobile.Python
import io.github.unofficialmohit.pythonmobile.PythonConfiguration
import kotlin.coroutines.Continuation
import kotlin.coroutines.EmptyCoroutineContext
import kotlin.coroutines.startCoroutine

internal class PythonMobileModule(private val context: ReactApplicationContext) :
  NativePythonMobileSpec(context) {

  override fun start(environment: ReadableMap, promise: Promise) =
    settle(promise) {
      val variables = environment.toHashMap().mapValues { (_, value) -> value.toString() }
      Python.start(context, PythonConfiguration(environment = variables))
      null
    }

  override fun send(request: String, promise: Promise) =
    settle(promise) { Python.call(BRIDGE, "answer", request).stringValue }

  /** Runs [body], which moves to Python's own thread by itself, and passes its outcome on. */
  private fun settle(promise: Promise, body: suspend () -> Any?) {
    val outcome =
      Continuation<Any?>(EmptyCoroutineContext) { result ->
        result.fold(promise::resolve) { promise.reject("ERR_PYTHON", it.message, it) }
      }
    body.startCoroutine(outcome)
  }

  companion object {
    const val NAME = NativePythonMobileSpec.NAME
    /** The file in the folder `python` of this library. */
    private const val BRIDGE = "python_mobile_react_native"
  }
}
