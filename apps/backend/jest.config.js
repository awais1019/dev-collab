export default {
  preset: "ts-jest/presets/default-esm",
  testEnvironment: "node",
  extensionsToTreatAsEsm: [".ts"],
  moduleNameMapper: {
    // Tests run against shared's TS source, not its built dist/ output —
    // keeps the suite source-driven (no build dependency, verifies the
    // actual source) and avoids ts-jest ESM resolution surprises against
    // compiled output. Production code still resolves the package.json
    // "exports" field (dist/), only Jest gets this override.
    "^@dev-collab/shared$": "<rootDir>/../../packages/shared/src/index.ts",
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
  transform: {
    "^.+\\.ts$": ["ts-jest", { useESM: true, tsconfig: "tsconfig.test.json" }],
  },
  testMatch: ["**/tests/**/*.test.ts"],
};
