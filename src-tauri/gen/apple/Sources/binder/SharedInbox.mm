// What another app shared with Binder through the Share extension (src-tauri/ios/Share).
//
// The extension leaves it in the App Group's `shared/` folder and opens Binder. Once Binder is in
// front, this moves a file to the app's cache folder, `shared/`, and opens the app's own address
// for it, `com.dwarsbit.binder:/share?…`, which src/share.rs reads. MainActivity.kt does the same
// on Android.

#import <UIKit/UIKit.h>

static NSString *const kGroup = @"group.com.dwarsbit.binder";

static void takeShared(void) {
  NSFileManager *files = NSFileManager.defaultManager;
  NSURL *inbox = [[files containerURLForSecurityApplicationGroupIdentifier:kGroup]
      URLByAppendingPathComponent:@"shared"];
  if (!inbox) return;
  NSURL *note = [inbox URLByAppendingPathComponent:@"shared.plist"];
  NSDictionary<NSString *, NSString *> *shared = [NSDictionary dictionaryWithContentsOfURL:note
                                                                                     error:nil];
  if (!shared) return;
  // Once: a share that can't be read isn't tried again.
  [files removeItemAtURL:note error:nil];

  NSMutableArray<NSURLQueryItem *> *query = [NSMutableArray array];
  NSString *name = shared[@"file"].lastPathComponent;
  if (name.length) {
    NSURL *cache = [files URLsForDirectory:NSCachesDirectory inDomains:NSUserDomainMask].firstObject;
    NSURL *folder = [[cache URLByAppendingPathComponent:NSBundle.mainBundle.bundleIdentifier]
        URLByAppendingPathComponent:@"shared"];
    // Only the latest share waits: older copies go.
    [files removeItemAtURL:folder error:nil];
    [files createDirectoryAtURL:folder withIntermediateDirectories:YES attributes:nil error:nil];
    if (![files moveItemAtURL:[inbox URLByAppendingPathComponent:name]
                        toURL:[folder URLByAppendingPathComponent:name]
                        error:nil])
      return;
    [query addObject:[NSURLQueryItem queryItemWithName:@"file" value:name]];
    [query addObject:[NSURLQueryItem queryItemWithName:@"type" value:shared[@"type"]]];
  } else {
    [query addObject:[NSURLQueryItem queryItemWithName:@"text" value:shared[@"text"]]];
  }

  NSURLComponents *address = [NSURLComponents componentsWithString:@"com.dwarsbit.binder:/share"];
  address.queryItems = query;
  // A plus stays as it is here, and would be read as a space.
  address.percentEncodedQuery =
      [address.percentEncodedQuery stringByReplacingOccurrencesOfString:@"+" withString:@"%2B"];
  UIApplication *app = UIApplication.sharedApplication;
  [app.delegate application:app openURL:address.URL options:@{}];
}

@interface SharedInbox : NSObject
@end

@implementation SharedInbox

+ (void)load {
  [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationDidBecomeActiveNotification
                                                  object:nil
                                                   queue:NSOperationQueue.mainQueue
                                              usingBlock:^(NSNotification *) {
                                                takeShared();
                                              }];
}

@end
