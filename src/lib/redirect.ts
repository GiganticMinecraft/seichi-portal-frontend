export const normalizeRedirectTarget = (
  redirectTo: string | null | undefined
) => {
  if (
    !redirectTo ||
    !redirectTo.startsWith('/') ||
    redirectTo.startsWith('//') ||
    // /api/proxy はブラウザが直接表示すべきでない内部APIパスのため、
    // 画面遷移先としては無効。
    redirectTo === '/api/proxy' ||
    redirectTo.startsWith('/api/proxy/')
  ) {
    return '/';
  }

  return redirectTo;
};

export const getLoginUrl = (target: string | null | undefined) => {
  const redirectTo = normalizeRedirectTarget(target);
  return redirectTo === '/'
    ? '/'
    : `/?redirectTo=${encodeURIComponent(redirectTo)}`;
};

export const isFormAnswerPage = (target: string) =>
  /^\/forms\/[^/?#]+(?:[?#]|$)/.test(target);
