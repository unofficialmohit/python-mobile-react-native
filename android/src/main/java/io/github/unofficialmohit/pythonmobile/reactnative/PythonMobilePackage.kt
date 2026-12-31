package io.github.unofficialmohit.pythonmobile.reactnative

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class PythonMobilePackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == PythonMobileModule.NAME) PythonMobileModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      PythonMobileModule.NAME to
        ReactModuleInfo(
          PythonMobileModule.NAME,
          PythonMobileModule.NAME,
          /* canOverrideExistingModule */ false,
          /* needsEagerInit */ false,
          /* isCxxModule */ false,
          /* isTurboModule */ true,
        )
    )
  }
}
