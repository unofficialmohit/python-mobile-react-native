#import "RNPythonMobile.h"

#if SWIFT_PACKAGE
// Here the Swift files are a module, which Objective-C++ can't import. So this repeats their interface. CocoaPods uses
// the generated one, and would refuse the calls below if the two were different.
@interface PythonMobileBridge : NSObject
+ (void)startWithEnvironment:(NSDictionary<NSString *, NSString *> *)environment
                  completion:(void (^)(NSError *error))completion;
+ (void)sendWithRequest:(NSString *)request completion:(void (^)(NSString *answer, NSError *error))completion;
@end
// Where Xcode puts it depends on whether the app uses `use_frameworks!`.
#elif __has_include(<PythonMobileReactNative/PythonMobileReactNative-Swift.h>)
#import <PythonMobileReactNative/PythonMobileReactNative-Swift.h>
#else
#import "PythonMobileReactNative-Swift.h"
#endif

@implementation RNPythonMobile

RCT_EXPORT_MODULE(PythonMobile)

- (void)start:(NSDictionary *)environment
      resolve:(RCTPromiseResolveBlock)resolve
       reject:(RCTPromiseRejectBlock)reject
{
  [PythonMobileBridge startWithEnvironment:environment
                                completion:^(NSError *error) {
                                  if (error == nil) {
                                    resolve(nil);
                                  } else {
                                    reject(@"ERR_PYTHON", error.localizedDescription, error);
                                  }
                                }];
}

- (void)send:(NSString *)request
     resolve:(RCTPromiseResolveBlock)resolve
      reject:(RCTPromiseRejectBlock)reject
{
  [PythonMobileBridge sendWithRequest:request
                           completion:^(NSString *answer, NSError *error) {
                             if (error == nil) {
                               resolve(answer);
                             } else {
                               reject(@"ERR_PYTHON", error.localizedDescription, error);
                             }
                           }];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativePythonMobileSpecJSI>(params);
}

@end
