# The production build of tarkeeb, used by the server flake (github:stdcout1/server,
# apps/tarkeeb.nix; docs/deployment.md):
#
#   bin/tarkeeb-api              the Hono API (apps/api), run through tsx; API_PORT, API_HOST
#   bin/tarkeeb-migrate          applies pending migrations (packages/db/src/migrate.ts)
#   bin/tarkeeb-seed             imports the books in data/books (idempotent)
#   share/tarkeeb/web            the built web app (apps/web/dist), served by nginx
#   share/tarkeeb/grammar-graph  the grammar-registry SVGs (npm run graph), Amiri embedded
#
# Nothing compiles to JS: the API and the db scripts run their TypeScript through tsx, as
# `npm start` does, so lib/tarkeeb keeps the source tree's layout (the seed finds data/books and
# docs/tarkib-spec/examples relative to packages/db/src).
#
# After a change to package-lock.json's packages, refresh npmDepsHash with
#   nix run --inputs-from . nixpkgs#prefetch-npm-deps -- package-lock.json
{
  lib,
  buildNpmPackage,
  makeWrapper,
  nodejs,
}:

let
  fs = lib.fileset;
in
buildNpmPackage {
  pname = "tarkeeb";
  version = "0.0.0";
  inherit nodejs;

  src = fs.toSource {
    root = ../.;
    fileset = fs.unions [
      ../package.json
      ../package-lock.json
      ../tsconfig.base.json
      ../packages
      ../apps
      ../data/books
      ../docs/tarkib-spec/examples
    ];
  };

  npmDepsHash = "sha256-WuF3BcPK6n3WtbL/IxTt8YMX2pOr25PYXNfMeoNWC5U=";

  nativeBuildInputs = [ makeWrapper ];

  # Only the web app has a build step (type-check, then Vite). The graphs need tsx, elkjs and
  # @fontsource/amiri, so they are drawn before the dev dependencies are pruned.
  buildPhase = ''
    runHook preBuild
    npm run build -w @tarkeeb/web
    npm run graph -- --out "$PWD/grammar-graph" --embed-fonts
    runHook postBuild
  '';

  # Not the default installer: it packs the root package through .gitignore, which drops dist/.
  installPhase = ''
    runHook preInstall

    # Keep only what the API and the db scripts load: drop the dev dependencies, and the web
    # workspace (built above, shipped as static files) with its runtime dependencies.
    node -e '
      const fs = require("node:fs");
      const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
      pkg.workspaces = pkg.workspaces.filter((w) => w !== "apps/web");
      fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
    '
    npm prune --omit=dev --no-save
    find node_modules -type d -empty -delete

    app=$out/lib/tarkeeb
    mkdir -p $app/apps $out/share/tarkeeb $out/bin
    cp -r package.json tsconfig.base.json node_modules packages data docs $app/
    cp -r apps/api $app/apps/

    cp -r apps/web/dist $out/share/tarkeeb/web
    cp -r grammar-graph $out/share/tarkeeb/grammar-graph

    makeWrapper ${lib.getExe nodejs} $out/bin/tarkeeb-api \
      --chdir $app/apps/api --add-flags "--import tsx src/index.ts"
    makeWrapper ${lib.getExe nodejs} $out/bin/tarkeeb-migrate \
      --chdir $app/packages/db --add-flags "--import tsx src/migrate.ts"
    makeWrapper ${lib.getExe nodejs} $out/bin/tarkeeb-seed \
      --chdir $app/packages/db --add-flags "--import tsx src/seed.ts"

    runHook postInstall
  '';

  meta = {
    description = "Hand-made tarkeeb (i'rab) of Arabic sentences: API, web app and grammar graphs";
    homepage = "https://github.com/stdcout1/tarkeebtool";
    mainProgram = "tarkeeb-api";
    platforms = lib.platforms.linux;
  };
}
