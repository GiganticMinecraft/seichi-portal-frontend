import { Alert } from '@mui/material';
import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { getSeichiProxyHeaders, getTurnstileSiteKey } from '@/env.server';
import * as sdk from '@/generated/api/sdk.gen';
import {
  authorizationHeader,
  BackendError,
  requireBackendData,
  requireBackendDataOrNotFound,
  serverApiClient,
} from '@/lib/server/backend';
import { getSession, requireUser } from '@/lib/server/session';

import AnswerForm from './_components/AnswerForm';
import { toActiveSubmissionRestriction } from './_lib/submissionErrors';

export const metadata: Metadata = {
  title: 'フォーム回答 | Seichi Portal',
};

// 自分自身の有効な投稿制限を取得する。取得できない場合(権限不足など)は
// 制限なしとして扱い、送信時のエラー表示に判定を委ねる。
const fetchOwnRestriction = async (session: {
  token: string;
  user: { id: string };
}) => {
  try {
    const restriction = await requireBackendData(
      sdk.getFormSubmissionRestriction({
        client: serverApiClient,
        headers: authorizationHeader(session.token),
        path: { uuid: session.user.id },
      })
    );

    return toActiveSubmissionRestriction(restriction);
  } catch (error) {
    if (error instanceof BackendError) {
      return null;
    }
    throw error;
  }
};

const Home = async ({ params }: { params: Promise<{ formId: string }> }) => {
  const session = await getSession();
  const isAuthenticated = session.state === 'authenticated';
  const { formId } = await params;
  const requestHeaders = isAuthenticated ? undefined : await headers();

  // ログイン時は認証ヘッダ付き、未ログイン時は匿名でフォームを取得する。
  // restriction はフォーム取得結果に依存しないため並列で取得する。
  const [form, restriction] = await Promise.all([
    requireBackendDataOrNotFound(
      sdk.getFormHandler({
        client: serverApiClient,
        ...(isAuthenticated
          ? { headers: authorizationHeader(session.token) }
          : {
              headers: getSeichiProxyHeaders(requestHeaders ?? new Headers()),
            }),
        path: { form_id: formId },
      })
    ).catch((error: unknown) => {
      if (error instanceof BackendError && error.status === 403) return null;
      throw error;
    }),
    isAuthenticated ? fetchOwnRestriction(session) : Promise.resolve(null),
  ]);

  // 閲覧自体に制限がある場合は、匿名回答の設定を取得する前に 403 になる。
  if (!isAuthenticated && !form?.settings.allow_temporary_answers) {
    await requireUser();
  }

  if (!form) {
    return (
      <Alert severity="error">このフォームを閲覧する権限がありません。</Alert>
    );
  }

  return (
    <AnswerForm
      questions={form.questions}
      formId={formId}
      title={form.title}
      description={form.description}
      isTemporary={!isAuthenticated}
      restriction={restriction}
      turnstileSiteKey={getTurnstileSiteKey()}
    />
  );
};

export default Home;
