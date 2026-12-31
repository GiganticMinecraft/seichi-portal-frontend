import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useLandingLogin } from '@/app/(public)/_components/useLandingLogin';
import FormPage from '@/app/(public)/forms/[formId]/page';
import { getSession } from '@/lib/server/session';

import { renderHook, renderWithProviders, screen, waitFor } from './render';

const { loginRedirect, router } = vi.hoisted(() => ({
  loginRedirect:
    vi.fn<(request: { redirectStartPage: string }) => Promise<void>>(),
  router: { push: vi.fn() },
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/headers', () => ({ headers: () => new Headers() }));
vi.mock('@/lib/server/session', () => ({
  getSession: vi.fn(() => ({ state: 'unauthenticated' })),
}));
vi.mock('@/generated/api/sdk.gen', () => ({
  getFormHandler: () => ({ response: new Response(null, { status: 403 }) }),
  getFormSubmissionRestriction: () => ({
    response: new Response(null, { status: 404 }),
  }),
}));
vi.mock('@azure/msal-react', () => {
  const msal = {
    accounts: [{}],
    instance: {
      loginRedirect,
      acquireTokenSilent: () => Promise.resolve({ accessToken: 'token' }),
    },
    inProgress: 'none',
  };
  return { useMsal: () => msal };
});
vi.mock('@/hooks/useTurnstileToken', () => {
  const getToken = () => Promise.resolve('turnstile');
  return { useTurnstileToken: () => ({ getToken }) };
});

const formUrl = '/forms/example?from=link';
const originalUrl = window.location.href;

const visit = async () => {
  window.history.replaceState(null, '', formUrl);
  const page = await FormPage({
    params: Promise.resolve({ formId: 'example' }),
  });
  return renderWithProviders(page);
};

afterEach(() => {
  window.history.replaceState(null, '', originalUrl);
  vi.unstubAllGlobals();
});

describe('フォーム取得時の 403', () => {
  it('未ログインなら利用者の操作で認証を始め、成功後はクエリを含む元のフォームへ戻る', async () => {
    const { unmount } = await visit();
    expect(loginRedirect).not.toHaveBeenCalled();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /Microsoft.*サインイン/ }));
    unmount();

    // Microsoft 認証から MSAL に指定した URL へ戻り、セッション作成に成功する。
    const request = loginRedirect.mock.calls[0]?.[0];
    if (!request) throw new Error('認証が開始されていません');
    window.history.replaceState(null, '', request.redirectStartPage);
    vi.stubGlobal('fetch', () => Promise.resolve(new Response()));
    renderHook(() => useLandingLogin(undefined));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith(formUrl);
    });
  });

  it('認証を開始できなかった場合はダイアログから再試行できる', async () => {
    loginRedirect.mockRejectedValueOnce(new Error('redirect failed'));
    const user = userEvent.setup();
    await visit();
    await user.click(
      screen.getByRole('button', { name: /Microsoft.*サインイン/ })
    );
    await user.click(
      await screen.findByRole('button', { name: 'もう一度サインイン' })
    );
    expect(loginRedirect).toHaveBeenCalledTimes(2);
  });

  it('認証状態を取得できない場合は再読み込みを案内する', async () => {
    vi.mocked(getSession).mockResolvedValueOnce({
      state: 'unavailable',
      reason: 'backend_unavailable',
    });
    await visit();
    expect(
      screen.getByRole('button', { name: 'ページを再読み込み' })
    ).toBeVisible();
  });

  it('ログイン済みなら再認証を求めず、権限不足を伝えてホームへ案内する', async () => {
    vi.mocked(getSession).mockResolvedValueOnce({
      state: 'authenticated',
      token: 'token',
      user: { id: 'user-id', name: 'Alice', role: 'STANDARD_USER' },
    });
    await visit();
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '閲覧する権限がありません'
    );
    expect(screen.getByRole('link', { name: 'ホームへ戻る' })).toHaveAttribute(
      'href',
      '/'
    );
    expect(
      screen.queryByRole('button', { name: /サインイン/ })
    ).not.toBeInTheDocument();
  });
});
