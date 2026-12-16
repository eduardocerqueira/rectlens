{
  description = "rectlens dev shell: re-exports nix-devshells#app, pinned by flake.lock";

  inputs.nix-devshells.url = "github:eduardocerqueira/nix-devshells";

  outputs =
    { nix-devshells, ... }:
    {
      # `nix develop` here == `nix-app` from nix-devshells, at the locked revision.
      devShells = builtins.mapAttrs (_: shells: { default = shells.app; }) nix-devshells.devShells;
    };
}
