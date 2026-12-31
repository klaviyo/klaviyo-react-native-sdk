{
  description = "Linux x86_64 build, lint and test shell for klaviyo-react-native-sdk";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs =
    { nixpkgs, ... }:
    let
      pkgs = nixpkgs.legacyPackages.x86_64-linux;
    in
    {
      devShells.x86_64-linux.default = pkgs.mkShellNoCC {
        packages = with pkgs; [
          curl
          nodejs_22
          (yarn.override { nodejs = nodejs_22; })
          unzip
        ];

        shellHook = ''
          export LC_ALL=C.UTF-8
          if [ -d /nix/repos ]; then
            export KLAVIYO_TOOLS_DIR=/nix/mage/tools
            export ANDROID_HOME=/nix/mage/tools/android-sdk
            export GRADLE_USER_HOME=/nix/mage/gradle
            export YARN_GLOBAL_FOLDER=/nix/mage/yarn
            export YARN_ENABLE_GLOBAL_CACHE=true
          fi
          export KLAVIYO_TOOLS_DIR="''${KLAVIYO_TOOLS_DIR:-$HOME/.cache/klaviyo-mobile-tools}"
          export ANDROID_HOME="''${ANDROID_HOME:-$KLAVIYO_TOOLS_DIR/android-sdk}"
          unset ANDROID_SDK_ROOT

          if bash ${./setup-android.sh} "platform-tools" "platforms;android-36" "build-tools;35.0.0" "build-tools;36.0.0" "ndk;28.2.13676358" "cmake;3.22.1" &&
            bash ${./setup-linters.sh}; then
            export JAVA_HOME="$KLAVIYO_TOOLS_DIR/jdk"
            export PATH="$KLAVIYO_TOOLS_DIR/ktlint-1.1.0:$KLAVIYO_TOOLS_DIR/bin:$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
            if ! sha256sum --check --status node_modules/.nix-yarn-lock 2>/dev/null; then
              if yarn install --immutable >&2; then
                sha256sum yarn.lock > node_modules/.nix-yarn-lock
              else
                export NIX_FLAKE_SHELLHOOK_FAILED=1
              fi
            fi
          else
            export NIX_FLAKE_SHELLHOOK_FAILED=1
          fi
        '';
      };
    };
}
