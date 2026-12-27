import Foundation

@main
enum RastNegarApp {
    static func main() {
        // Hand the main thread directly to Rust/Slint's UIKit event loop.
        // UIKit instantiates SlintWindowSceneDelegate via Info.plist UIApplicationSceneManifest.
        rastnegar_ios_start()
    }
}
