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
          (writeShellScriptBin "yarn" ''exec node ${yarn}/libexec/yarn/bin/yarn.js "$@"'')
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

          repo_root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
          android_version() { sed -n "s/^ *$1 *= *\"\{0,1\}\([0-9][0-9.]*\).*/\1/p" "$repo_root/example/android/build.gradle"; }

          if node_bin="$(bash ${./setup-node.sh} "$repo_root/.nvmrc")" &&
            bash ${./setup-android.sh} "platform-tools" "platforms;android-$(android_version compileSdkVersion)" "build-tools;$(android_version buildToolsVersion)" "ndk;$(android_version ndkVersion)" &&
            bash ${./setup-linters.sh}; then
            export JAVA_HOME="$KLAVIYO_TOOLS_DIR/jdk"
            export PATH="$node_bin:$KLAVIYO_TOOLS_DIR/ktlint-1.1.0:$KLAVIYO_TOOLS_DIR/bin:$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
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
          unset -f android_version
        '';
      };
    };
}
