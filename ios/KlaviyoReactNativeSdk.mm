#import "KlaviyoReactNativeSdk.h"
#if __has_include(<klaviyo_react_native_sdk/klaviyo_react_native_sdk-Swift.h>)
#import <klaviyo_react_native_sdk/klaviyo_react_native_sdk-Swift.h>
#else
#import "klaviyo_react_native_sdk-Swift.h"
#endif

@interface KlaviyoReactNativeSdk ()
@property (atomic, assign) BOOL formsInvalidated;
@property (atomic, assign) NSUInteger formsGeneration;
@property (nonatomic, copy) NSString *formsRegistrationEpoch;
@property (nonatomic, copy) void (^formsFailureForwarder)(void);
@end

static __weak KlaviyoReactNativeSdk *formsOwner;
static __weak KlaviyoReactNativeSdk *lifecycleOwner;
static __weak KlaviyoReactNativeSdk *displayGateOwner;

@implementation KlaviyoReactNativeSdk
RCT_EXPORT_MODULE()

// this is required if we are using constantsToExport (read constantsToExport docs for more info)
+ (BOOL)requiresMainQueueSetup {
    return YES;
}

- (NSArray<NSString *> *)supportedEvents {
    return @[@"FormLifecycleEvent", @"FormWillDisplay", @"KlaviyoFormsFailure", @"klaviyo:authTokenRequested", @"klaviyo:inboxChanged"];
}

// The values here eventually should come from the iOS SDK once exposed there.
- (NSDictionary *)constantsToExport {
    return @{
        @"PROFILE_KEYS": [KlaviyoBridge getProfilePropertyKeys],
        @"EVENT_NAMES": [KlaviyoBridge getEventTypesKeys],
        @"FORMS_AVAILABLE": @([KlaviyoBridge isFormsAvailable]),
        @"LOCATION_AVAILABLE": @([KlaviyoBridge isLocationAvailable]),
        // Opt-in: only true when KLAVIYO_INCLUDE_INBOX is set at pod install time.
        @"INBOX_AVAILABLE": @([KlaviyoBridge isInboxAvailable]),
    };
}

RCT_EXPORT_METHOD(initialize: (NSString *)apiKey)
{
    [KlaviyoBridge initialize: apiKey];
}

RCT_EXPORT_METHOD(setLoggingEnabled: (BOOL)enabled)
{
    [KlaviyoBridge setLoggingEnabled: enabled];
}

RCT_EXPORT_METHOD(isLoggingEnabled: (RCTResponseSenderBlock)callback) {
    callback(@[@([KlaviyoBridge isLoggingEnabled])]);
}

RCT_EXPORT_METHOD(setProfileAttribute: (NSString *)key value:(NSString *)value)
{
    [KlaviyoBridge setProfileAttribute:key value:value];
}

RCT_EXPORT_METHOD(setProfile: (NSDictionary *)profileDict)
{
    [KlaviyoBridge setProfile:profileDict];
}

RCT_EXPORT_METHOD(setExternalId: (NSString *)externalId)
{
    [KlaviyoBridge setExternalId: externalId];
}

RCT_EXPORT_METHOD(getExternalId: (RCTResponseSenderBlock)callback) {
    NSString *externalId = [KlaviyoBridge getExternalId];
    callback(@[externalId]);
}

RCT_EXPORT_METHOD(setEmail: (NSString *)email)
{
    [KlaviyoBridge setEmail: email];
}

RCT_EXPORT_METHOD(getEmail: (RCTResponseSenderBlock)callback) {
    NSString *email = [KlaviyoBridge getEmail];
    callback(@[email]);
}

RCT_EXPORT_METHOD(setPhoneNumber: (NSString *)phoneNumber)
{
    [KlaviyoBridge setPhoneNumber: phoneNumber];
}

RCT_EXPORT_METHOD(getPhoneNumber: (RCTResponseSenderBlock)callback) {
    NSString *phoneNumber = [KlaviyoBridge getPhoneNumber];
    callback(@[phoneNumber]);
}

RCT_EXPORT_METHOD(setPushToken: (NSString *)pushToken)
{
    [KlaviyoBridge setPushToken: pushToken];
}

RCT_EXPORT_METHOD(getPushToken: (RCTResponseSenderBlock)callback) {
    NSString *pushToken = [KlaviyoBridge getPushToken];
    callback(@[pushToken]);
}

RCT_EXPORT_METHOD(setBadgeCount: (nonnull NSNumber *)count)
{
    [KlaviyoBridge setBadgeCount: count.intValue];
}

RCT_EXPORT_METHOD(resetProfile)
{
    [KlaviyoBridge resetProfile];
}

RCT_EXPORT_METHOD(handleUniversalTrackingLink: (NSString *)trackingLinkString)
{
    if (trackingLinkString == nil || [trackingLinkString length] == 0) {
        NSLog(@"[Klaviyo] Error: Empty or nil tracking link provided");
        return;
    }
    
    NSURL *trackingLink = [NSURL URLWithString:trackingLinkString];
    if (trackingLink == nil) {
        NSLog(@"[Klaviyo] Error: Invalid tracking link format: %@", trackingLinkString);
        return;
    }
    
    [KlaviyoBridge handleUniversalTrackingLink:trackingLink];
}

RCT_EXPORT_METHOD(createEvent: (NSDictionary *) event)
{
    [KlaviyoBridge createEventWithEvent:event];
}

RCT_EXPORT_METHOD(createSubscription: (NSDictionary *) subscription)
{
    [KlaviyoBridge createSubscriptionWithSubscription:subscription];
}

RCT_EXPORT_METHOD(registerForInAppForms: (NSDictionary *)configuration registrationEpoch:(NSString *)registrationEpoch) {
    NSUInteger generation = self.formsGeneration;
    __weak __typeof__(self) weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.formsInvalidated || self.formsGeneration != generation) return;
        if ((formsOwner && formsOwner != self) ||
            (self.formsRegistrationEpoch && ![self.formsRegistrationEpoch isEqualToString:registrationEpoch])) {
            [KlaviyoBridge unregisterFromInAppForms];
        }
        if (![self.formsRegistrationEpoch isEqualToString:registrationEpoch]) {
            self.formsRegistrationEpoch = registrationEpoch;
            self.formsFailureForwarder = ^{
                __strong __typeof__(weakSelf) strongSelf = weakSelf;
                if (strongSelf && !strongSelf.formsInvalidated && strongSelf.formsGeneration == generation &&
                    [strongSelf.formsRegistrationEpoch isEqualToString:registrationEpoch] && formsOwner == strongSelf) {
                    [strongSelf sendEventWithName:@"KlaviyoFormsFailure" body:@{@"registrationEpoch": registrationEpoch}];
                }
            };
        }
        formsOwner = self;
        [KlaviyoBridge registerForInAppFormsWithConfiguration:configuration onFailure:self.formsFailureForwarder];
    });
}

RCT_EXPORT_METHOD(startFormsPreview: (NSString *)token) {
    dispatch_async(dispatch_get_main_queue(), ^{
        [KlaviyoBridge startFormsPreview:token];
    });
}

RCT_EXPORT_METHOD(handleFormsPreviewLink: (NSString *)url
                  resolver: (RCTPromiseResolveBlock)resolve
                  rejecter: (RCTPromiseRejectBlock)reject) {
    dispatch_async(dispatch_get_main_queue(), ^{
        @try {
            resolve(@([KlaviyoBridge handleFormsPreviewLink:url]));
        } @catch (NSException *exception) {
            resolve(@NO);
        }
    });
}

RCT_EXPORT_METHOD(endFormsPreview) {
    dispatch_async(dispatch_get_main_queue(), ^{
        [KlaviyoBridge endFormsPreview];
    });
}

RCT_EXPORT_METHOD(unregisterFromInAppForms) {
    NSUInteger generation;
    @synchronized (self) {
        generation = ++self.formsGeneration;
    }
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.formsInvalidated || self.formsGeneration != generation) return;
        [self clearFormsRegistrationUnregisteringIfUnowned:YES];
    });
}

RCT_EXPORT_METHOD(openForm:(NSString *)formId) {
    NSUInteger generation = self.formsGeneration;
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.formsInvalidated || self.formsGeneration != generation) return;
        [KlaviyoBridge openForm:formId];
    });
}

- (void)clearFormsRegistrationUnregisteringIfUnowned:(BOOL)unregisterIfUnowned {
    self.formsRegistrationEpoch = nil;
    self.formsFailureForwarder = nil;
    KlaviyoReactNativeSdk *owner = formsOwner;
    if (owner != self && !(unregisterIfUnowned && owner == nil)) return;
    formsOwner = nil;
    [KlaviyoBridge unregisterFromInAppForms];
}

- (void)invalidate {
    @synchronized (self) {
        self.formsInvalidated = YES;
        ++self.formsGeneration;
    }
    dispatch_async(dispatch_get_main_queue(), ^{
        [self clearFormsRegistrationUnregisteringIfUnowned:NO];
        [self clearFormLifecycleHandler];
        [self clearFormWillDisplayHandler];
    });
    [super invalidate];
}

RCT_EXPORT_METHOD(registerGeofencing) {
    dispatch_async(dispatch_get_main_queue(), ^{
        [KlaviyoBridge registerGeofencing];
    });
}

RCT_EXPORT_METHOD(unregisterGeofencing) {
    dispatch_async(dispatch_get_main_queue(), ^{
        [KlaviyoBridge unregisterGeofencing];
    });
}

RCT_EXPORT_METHOD(getCurrentGeofences: (RCTResponseSenderBlock)callback) {
    dispatch_async(dispatch_get_main_queue(), ^{
        [KlaviyoBridge getCurrentGeofencesWithCallback:^(NSDictionary *result) {
            callback(@[result]);
        }];
    });
}

RCT_EXPORT_METHOD(registerFormLifecycleHandler) {
    __weak __typeof__(self) weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.formsInvalidated) return;
        lifecycleOwner = self;
        [KlaviyoBridge registerFormLifecycleHandlerWithCallback:^(NSDictionary *eventData) {
            __strong __typeof__(weakSelf) strongSelf = weakSelf;
            if (strongSelf && !strongSelf.formsInvalidated && lifecycleOwner == strongSelf) {
                [strongSelf sendEventWithName:@"FormLifecycleEvent" body:eventData];
            }
        }];
    });
}

RCT_EXPORT_METHOD(unregisterFormLifecycleHandler) {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (!self.formsInvalidated) [self clearFormLifecycleHandler];
    });
}

- (void)clearFormLifecycleHandler {
    if (lifecycleOwner != self) return;
    lifecycleOwner = nil;
    [KlaviyoBridge unregisterFormLifecycleHandler];
}

RCT_EXPORT_METHOD(registerFormWillDisplayHandler) {
    __weak __typeof__(self) weakSelf = self;
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.formsInvalidated) return;
        displayGateOwner = self;
        [KlaviyoBridge registerFormWillDisplayHandlerWithEmit:^BOOL(NSDictionary *request) {
            __strong __typeof__(weakSelf) strongSelf = weakSelf;
            if (!strongSelf || strongSelf.formsInvalidated || displayGateOwner != strongSelf) return NO;
            [strongSelf sendEventWithName:@"FormWillDisplay" body:request];
            return YES;
        }];
    });
}

RCT_EXPORT_METHOD(respondToFormWillDisplay: (NSString *)requestId accepted:(BOOL)accepted) {
    dispatch_async(dispatch_get_main_queue(), ^{
        if (self.formsInvalidated) return;
        [KlaviyoBridge respondToFormWillDisplayWithRequestId:requestId accepted:accepted];
    });
}

RCT_EXPORT_METHOD(unregisterFormWillDisplayHandler) {
    dispatch_async(dispatch_get_main_queue(), ^{
        [self clearFormWillDisplayHandler];
    });
}

- (void)clearFormWillDisplayHandler {
    if (displayGateOwner != self) return;
    displayGateOwner = nil;
    [KlaviyoBridge unregisterFormWillDisplayHandler];
}

RCT_EXPORT_METHOD(registerAuthTokenProvider) {
    __weak __typeof__(self) weakSelf = self;
    [KlaviyoBridge registerAuthTokenProviderWithEmit:^BOOL(NSDictionary *body) {
        __strong __typeof__(weakSelf) strongSelf = weakSelf;
        if (strongSelf == nil) {
            // Module deallocated — the event can't be delivered to JS, so
            // report failure to emit and let the bridge fail the request fast.
            return NO;
        }
        [strongSelf sendEventWithName:@"klaviyo:authTokenRequested" body:body];
        return YES;
    }];
}

RCT_EXPORT_METHOD(unregisterAuthTokenProvider) {
    [KlaviyoBridge unregisterAuthTokenProvider];
}

RCT_EXPORT_METHOD(respondToAuthTokenRequest: (NSString *)identifier response:(NSDictionary *)response) {
    NSString *jwt = [response[@"jwt"] isKindOfClass:[NSString class]] ? response[@"jwt"] : nil;
    NSString *error = [response[@"error"] isKindOfClass:[NSString class]] ? response[@"error"] : nil;
    BOOL isConnectivityError = [response[@"isConnectivityError"] isKindOfClass:[NSNumber class]]
        ? [response[@"isConnectivityError"] boolValue]
        : NO;
    [KlaviyoBridge respondToAuthTokenRequestWithId:identifier jwt:jwt error:error isConnectivityError:isConnectivityError];
}

#pragma mark - Mobile Inbox

RCT_EXPORT_METHOD(fetchInboxPage: (NSDictionary *)options
                  resolver: (RCTPromiseResolveBlock)resolve
                  rejecter: (RCTPromiseRejectBlock)reject) {
    [KlaviyoBridge fetchInboxPageWithOptions:options
                                      resolve:^(NSDictionary *page) {
                                          resolve(page);
                                      }
                                       reject:^(NSString *code, NSString *message) {
                                           reject(code, message, nil);
                                       }];
}

RCT_EXPORT_METHOD(fetchInboxUnreadCount: (NSArray *)types
                  resolver: (RCTPromiseResolveBlock)resolve
                  rejecter: (RCTPromiseRejectBlock)reject) {
    [KlaviyoBridge fetchInboxUnreadCountWithTypes:types resolve:^(NSNumber *count) {
        resolve(count);
    } reject:^(NSString *code, NSString *message) {
        reject(code, message, nil);
    }];
}

RCT_EXPORT_METHOD(updateInboxMessageState: (NSString *)messageId
                  state: (NSString *)state
                  resolver: (RCTPromiseResolveBlock)resolve
                  rejecter: (RCTPromiseRejectBlock)reject) {
    [KlaviyoBridge updateInboxMessageStateWithId:messageId
                                           state:state
                                         resolve:^(BOOL messageExists) {
                                             resolve(@(messageExists));
                                         }
                                          reject:^(NSString *code, NSString *message) {
                                              reject(code, message, nil);
                                          }];
}

RCT_EXPORT_METHOD(trackInboxMessageClick: (NSString *)messageId
                  actionId: (NSString *)actionId
                  properties: (NSDictionary *)properties
                  resolver: (RCTPromiseResolveBlock)resolve
                  rejecter: (RCTPromiseRejectBlock)reject) {
    [KlaviyoBridge trackInboxMessageClickWithId:messageId
                                       actionId:actionId
                                     properties:properties
                                        resolve:^(BOOL queued) {
                                            resolve(@(queued));
                                        }
                                         reject:^(NSString *code, NSString *message) {
                                             reject(code, message, nil);
                                         }];
}

RCT_EXPORT_METHOD(updateInboxMessageStates: (NSString *)state
                  readFilter: (NSString *)readFilter
                  archiveFilter: (NSString *)archiveFilter
                  types: (NSArray *)types
                  resolver: (RCTPromiseResolveBlock)resolve
                  rejecter: (RCTPromiseRejectBlock)reject) {
    [KlaviyoBridge updateInboxMessageStatesWithState:state
                                          readFilter:readFilter
                                       archiveFilter:archiveFilter
                                               types:types
                                             resolve:^(NSNumber *changedCount) {
                                                 resolve(changedCount);
                                             }
                                              reject:^(NSString *code, NSString *message) {
                                                  reject(code, message, nil);
                                              }];
}

RCT_EXPORT_METHOD(updateInboxMessageStatesByIds: (NSString *)state
                  ids: (NSArray<NSString *> *)ids
                  resolver: (RCTPromiseResolveBlock)resolve
                  rejecter: (RCTPromiseRejectBlock)reject) {
    [KlaviyoBridge updateInboxMessageStatesByIdsWithState:state
                                                      ids:ids
                                                  resolve:^(NSNumber *changedCount) {
                                                      resolve(changedCount);
                                                  }
                                                   reject:^(NSString *code, NSString *message) {
                                                       reject(code, message, nil);
                                                   }];
}

RCT_EXPORT_METHOD(clearInbox: (NSArray *)types
                  resolver: (RCTPromiseResolveBlock)resolve
                  rejecter: (RCTPromiseRejectBlock)reject) {
    [KlaviyoBridge clearInboxWithTypes:types resolve:^(NSNumber *clearedCount) {
        resolve(clearedCount);
    } reject:^(NSString *code, NSString *message) {
        reject(code, message, nil);
    }];
}

RCT_EXPORT_METHOD(registerInboxChangeHandler) {
    __weak __typeof__(self) weakSelf = self;
    [KlaviyoBridge registerInboxChangeHandlerWithEmit:^BOOL{
        __strong __typeof__(weakSelf) strongSelf = weakSelf;
        if (strongSelf == nil) {
            // Module deallocated — nothing can consume the invalidation, so report failure and let
            // the bridge stop iterating the native change signal.
            return NO;
        }
        // `sendEventWithName:` must run on the main thread; the native change stream yields from a
        // background task.
        dispatch_async(dispatch_get_main_queue(), ^{
            [strongSelf sendEventWithName:@"klaviyo:inboxChanged" body:nil];
        });
        return YES;
    }];
}

RCT_EXPORT_METHOD(unregisterInboxChangeHandler) {
    [KlaviyoBridge unregisterInboxChangeHandler];
}

@end
