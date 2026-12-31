import { describe, expect, it, vi } from 'vitest';

import FormPage from '@/app/(public)/forms/[formId]/page';

const { getForm, getToken } = vi.hoisted(() => ({
  getForm: vi.fn(),
  getToken: vi.fn(),
}));

vi.mock('@/app/(public)/forms/[formId]/_components/AnswerForm', () => ({
  default: () => null,
}));
vi.mock('@/user-token/mcToken', () => ({ getCachedToken: getToken }));
vi.mock('@/generated/api/sdk.gen', () => ({
  getFormHandler: getForm,
  getMyUserInfo: () => ({
    response: new Response(),
    data: { id: 'user-id', name: 'Alice', role: 'STANDARD_USER' },
  }),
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
  it('未認証で閲覧を拒否された場合は復帰先を保持してログインへ遷移する', async () => {
    getForm.mockResolvedValue({
      response: new Response(null, { status: 403 }),
    });
    await expect(visit()).rejects.toHaveProperty(
      'digest',
      expect.stringContaining('/?redirectTo=%2Fforms%2Fexample%3Ffrom%3Dlink')
    );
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

  it('ログイン後も閲覧できない場合は再ログインを求めず権限不足を表示する', async () => {
    getToken.mockResolvedValueOnce('token');
    getForm.mockResolvedValue({
      response: new Response(null, { status: 403 }),
    });
    const page = await visit();
    expect(page.props).toHaveProperty('severity', 'error');
    expect(page.props).toHaveProperty(
      'children',
      expect.stringContaining('権限')
    );
  });
});
