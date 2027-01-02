/** The settings of python-mobile-react-native, for `python-mobile.config.ts` next to the app's package.json. */
export interface PythonMobileConfig {
  /** The folder with your Python code. By default `python`. */
  projectDir?: string;

  /**
   * Files and folders of the Python packages to leave out, such as `**\/tests`, `twisted/conch/ssh` or
   * `lxml/html/diff*.so`.
   *
   * They are seen from the folder with all packages. `*` stands for any part of a name, and `**` for any folders.
   */
  exclude?: readonly string[];

  /**
   * Whether the app contains the source code of Python's library and of the packages, next to the compiled files that
   * Python runs. By default it does, because some packages read their own source.
   */
  sources?: boolean;

  /**
   * Whether the app contains the parts of Python's library that are for developers, such as `pdb`, `profiling` and
   * `unittest`. By default it does. `doctest` and `cProfile` need them.
   */
  developerTools?: boolean;

  ios?: {
    /** For packages that need a newer iOS than your app, such as `17.0`. The build says which. */
    minimumVersion?: string;
  };
}

/** Returns the settings as they are. It's there so that your editor knows them and checks them. */
export function defineConfig(config: PythonMobileConfig): PythonMobileConfig;
