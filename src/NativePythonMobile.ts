import { TurboModuleRegistry } from 'react-native';
import type { CodegenTypes, TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  /** Starts the interpreter. `environment` maps names to texts. */
  start(environment: CodegenTypes.UnsafeObject): Promise<void>;
  /** Passes a request to python/python_mobile_react_native.py and returns its answer, both as JSON. */
  send(request: string): Promise<string>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('PythonMobile');
