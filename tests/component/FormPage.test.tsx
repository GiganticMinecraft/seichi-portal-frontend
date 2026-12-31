import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import FormPage from '@/app/(public)/forms/[formId]/page';
import { getMyUserInfo } from '@/generated/api/sdk.gen';

import { renderWithProviders, screen } from './render';

const { getForm, getToken, loginRedirect } = vi.hoisted(() => ({
  loginRedirect: vi.fn(),
  getForm: vi.fn(),
  getToken: vi.fn(),
}));

vi.mock('@/app/(public)/forms/[formId]/_components/AnswerForm', () => ({
  default: () => null,
}));
vi.mock('@azure/msal-react', () => ({
  useMsal: () => ({ instance: { loginRedirect }, inProgress: 'none' }),
}));
vi.mock('@/user-token/mcToken', () => ({ getCachedToken: getToken }));
vi.mock('@/generated/api/sdk.gen', () => ({
  getFormHandler: getForm,
  getMyUserInfo: vi.fn(() => ({
    response: new Response(),
    data: { id: 'user-id', name: 'Alice', role: 'STANDARD_USER' },
  })),
  getFormSubmissionRestriction: () => ({
    response: new Response(null, { status: 404 }),
  }),
}));
vi.mock('next/headers', () => ({
  headers: () => new Headers({ 'x-current-path': '/forms/example?from=link' }),
}));

const visit = () =>
  FormPage({ params: Promise.resolve({ formId: 'example' }) });

describe('フォーム回答ページ', () => {
  it('未認証で閲覧を拒否された場合は案内を表示し、利用者の操作で元のフォームを復帰先にして認証を始める', async () => {
    getForm.mockResolvedValue({
      response: new Response(null, { status: 403 }),
    });
    const originalUrl = window.location.href;
    window.history.replaceState(null, '', '/forms/example?from=link');
    try {
      renderWithProviders(await visit());
      expect(
        screen.getByRole('heading', {
          name: /フォームの閲覧にはサインインが必要/,
        })
      ).toBeVisible();
      expect(loginRedirect).not.toHaveBeenCalled();
      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: /Microsoft.*サインイン/ }));
      expect(loginRedirect).toHaveBeenCalledWith(
        expect.objectContaining({
          redirectStartPage: '/?redirectTo=%2Fforms%2Fexample%3Ffrom%3Dlink',
        })
      );
    } finally {
      window.history.replaceState(null, '', originalUrl);
    }
  });

  it('Microsoft 認証を開始できなかったときは同じフォームを復帰先にして再試行できる', async () => {
    getForm.mockResolvedValue({
      response: new Response(null, { status: 403 }),
    });
    loginRedirect.mockRejectedValueOnce(new Error('redirect failed'));
    const originalUrl = window.location.href;
    window.history.replaceState(null, '', '/forms/example?from=link');
    try {
      const user = userEvent.setup();
      renderWithProviders(await visit());
      await user.click(
        screen.getByRole('button', { name: /Microsoft.*サインイン/ })
      );
      expect(await screen.findByRole('dialog')).toHaveTextContent(
        'サインイン画面への遷移に失敗'
      );
      await user.click(
        screen.getByRole('button', { name: 'もう一度サインイン' })
      );
      expect(loginRedirect).toHaveBeenCalledTimes(2);
      expect(loginRedirect).toHaveBeenLastCalledWith(
        expect.objectContaining({
          redirectStartPage: '/?redirectTo=%2Fforms%2Fexample%3Ffrom%3Dlink',
        })
      );
    } finally {
      window.history.replaceState(null, '', originalUrl);
    }
  });

  it.each([true, false])(
    '閲覧できる場合は匿名回答の可否 (%s) にかかわらずフォームに留まる',
    async (allowed) => {
      getForm.mockResolvedValue({
        response: new Response(),
        data: {
          title: '公開フォーム',
          settings: { allow_temporary_answers: allowed },
        },
      });
      expect((await visit()).props).toMatchObject({
        title: '公開フォーム',
        isAuthenticated: false,
        allowTemporaryAnswers: allowed,
      });
    }
  );

  it('認証状態を確認できない場合は未ログインと決めつけない', async () => {
    getToken.mockResolvedValueOnce('token');
    vi.mocked(getMyUserInfo).mockRejectedValueOnce(new Error('unavailable'));
    getForm.mockResolvedValue({
      response: new Response(null, { status: 403 }),
    });
    renderWithProviders(await visit());
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'サインイン状態を確認できませんでした'
    );
    expect(
      screen.getByRole('button', { name: 'ページを再読み込み' })
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'ホームへ戻る' })).toHaveAttribute(
      'href',
      '/'
    );
  });

  it('ログイン後も閲覧できない場合は再ログインを求めず権限不足を表示する', async () => {
    getToken.mockResolvedValueOnce('token');
    getForm.mockResolvedValue({
      response: new Response(null, { status: 403 }),
    });
    renderWithProviders(await visit());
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
