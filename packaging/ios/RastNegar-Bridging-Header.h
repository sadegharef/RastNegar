#ifndef RASTNEGAR_BRIDGING_HEADER_H
#define RASTNEGAR_BRIDGING_HEADER_H

#ifdef __cplusplus
extern "C" {
#endif

/// Starts the Pure Native Rust RastNegar Slint/UIKit event loop on the main thread.
void rastnegar_ios_start(void);

/// Starts RastNegar with an optional UTF-8 local document path to open immediately.
void rastnegar_ios_start_with_path(const char * _Nullable path_utf8);

#ifdef __cplusplus
}
#endif

#endif /* RASTNEGAR_BRIDGING_HEADER_H */
