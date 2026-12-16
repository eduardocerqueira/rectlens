{
  description = "rectlens dev shell: re-exports nix-devshells#app, pinned by flake.lock";

  inputs.nix-devshells.url = "github:eduardocerqueira/nix-devshells";

  outputs =
    { nix-devshells, ... }:
    {
      devShells = builtins.mapAttrs (
        system: shells:
        let
          pkgs = nix-devshells.inputs.nixpkgs.legacyPackages.${system};
        in
        {
          # `nix develop` here == `nix-app` from nix-devshells, at the locked revision.
          default = shells.app;
          # `nix develop .#demo`: the same shell plus ffmpeg, for scripts/demo.sh.
          demo = pkgs.mkShell {
            inputsFrom = [ shells.app ];
            packages = [ pkgs.ffmpeg ];
          };
        }
      ) nix-devshells.devShells;
    };
}
