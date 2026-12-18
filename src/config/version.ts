export type AppBuildEnv = 'production' | 'preview' | 'local';

export const appVersionInfo = {
  version: __APP_VERSION__,
  buildEnv: __APP_BUILD_ENV__,
  commitSha: __APP_GIT_SHA__,
  branch: __APP_GIT_BRANCH__,
} as const;
