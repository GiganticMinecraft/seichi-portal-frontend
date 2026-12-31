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
  it.each([
    { status: 403, data: undefined },
    { status: 200, data: { settings: { allow_temporary_answers: false } } },
  ])(
    '未認証で回答できない場合は取得結果が $status でも復帰先を保持してログインへ遷移する',
    async ({ status, data }) => {
      getForm.mockResolvedValue({
        response: new Response(null, { status }),
        data,
      });
      await expect(visit()).rejects.toHaveProperty(
        'digest',
        expect.stringContaining('/?redirectTo=%2Fforms%2Fexample%3Ffrom%3Dlink')
      );
    }
  );

  it('匿名回答を許可したフォームは未認証のまま回答できる', async () => {
    getForm.mockResolvedValue({
      response: new Response(),
      data: { settings: { allow_temporary_answers: true } },
    });
    expect((await visit()).props).toMatchObject({ isTemporary: true });
  });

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
