{ pkgs, lib, config, inputs, ... }:
let
  # Match the system node (v24) so builds behave the same inside and outside the shell.
  nodejs = pkgs.nodejs_24;

  db = {
    name = "tarkeebtool";
    user = "tarkeebtool";
    password = "tarkeebtool";
    host = "127.0.0.1";
    # 5433 so it doesn't clash with other devenv postgres instances on 5432.
    port = 5433;
  };
in
{
  # https://devenv.sh/basics/
  env = {
    DATABASE_URL = "postgresql://${db.user}:${db.password}@${db.host}:${toString db.port}/${db.name}";
    # Separate database for the API tests and e2e, so test runs never touch your work.
    TEST_DATABASE_URL = "postgresql://${db.user}:${db.password}@${db.host}:${toString db.port}/${db.name}_test";
    PGPASSWORD = db.password;
    # PGHOST / PGPORT / PGDATA are exported by services.postgres.
    # No PGUSER / PGDATABASE: devenv's first-run initialDatabases script would connect as the
    # role it is about to create and fail. Use `psql "$DATABASE_URL"`.

    # Playwright: use the Nix-built browsers (the npm-downloaded ones don't run on NixOS).
    # Keep @playwright/test in apps/web pinned to the same version as pkgs.playwright-driver.
    PLAYWRIGHT_BROWSERS_PATH = "${pkgs.playwright-driver.browsers}";
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1";
    PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = "true";
  };

  # .env (secrets / overrides) is loaded by direnv in .envrc; devenv's dotenv
  # integration is not supported with the flake integration.

  # https://devenv.sh/packages/
  packages = [
    pkgs.git
    pkgs.gh
    pkgs.pgweb

    # PDF pages as images for the AI book pipeline (npm run books:ai): pdftoppm, pdfinfo, pdftotext
    pkgs.poppler-utils

    # native addon toolchain (node-gyp) for any deps without prebuilt binaries
    pkgs.python3
    pkgs.gcc
    pkgs.gnumake
    pkgs.pkg-config
    pkgs.openssl
  ];

  # https://devenv.sh/languages/
  languages.javascript = {
    enable = true;
    package = nodejs;
    npm.enable = true;
  };
  languages.typescript.enable = true;

  # https://devenv.sh/services/
  services.postgres = {
    enable = true;
    package = pkgs.postgresql_17;
    listen_addresses = db.host;
    port = db.port;
    # Only created on a fresh data dir; on an existing one create the test DB once with
    # `createdb -h 127.0.0.1 -p 5433 -O tarkeebtool tarkeebtool_test`.
    initialDatabases = [
      { name = db.name; user = db.user; pass = db.password; }
      { name = "${db.name}_test"; user = db.user; pass = db.password; }
    ];
  };

  # https://devenv.sh/processes/
  # API (:8787) + web (:5173), started once Postgres passes its readiness probe.
  processes.dev = {
    exec = "npm run dev";
    process-compose.depends_on.postgres.condition = "process_healthy";
  };

  enterShell = ''
    export PATH="$DEVENV_ROOT/node_modules/.bin:$PATH"
    echo "node $(node --version) | npm $(npm --version) | DATABASE_URL=$DATABASE_URL"
  '';

  # See full reference at https://devenv.sh/reference/options/
}
