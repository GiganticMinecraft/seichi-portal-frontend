import { Container, Stack, Typography } from '@mui/material';
import type { Metadata } from 'next';
import { headers } from 'next/headers';

import ErrorDialog from '@/app/_components/ErrorDialog';
import { SigninButton } from '@/app/_components/SigninButton';
import { getSeichiProxyHeaders, getTurnstileSiteKey } from '@/env.server';
import * as sdk from '@/generated/api/sdk.gen';
import {
  authorizationHeader,
  BackendError,
  requireBackendData,
  requireBackendDataOrNotFound,
  serverApiClient,
} from '@/lib/server/backend';
import { getSession } from '@/lib/server/session';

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

const FormSignInPrompt = () => (
  <Container maxWidth="sm" sx={{ py: { xs: 4, md: 8 } }}>
    <Stack spacing={3}>
      <Typography variant="h5" component="h1">
        フォームの閲覧にはサインインが必要です
      </Typography>
      <Typography>
        このフォームの閲覧権限を確認します。整地鯖でプレイしたことのある
        Minecraft アカウントに紐づいた Microsoft
        アカウントでサインインしてください。
      </Typography>
      <Typography color="textSecondary">
        サインイン後、このフォームに戻ります。閲覧権限がない場合は、サインインしても内容を確認できません。
      </Typography>
      <SigninButton variant="contained">
        Microsoft アカウントでサインイン
      </SigninButton>
    </Stack>
  </Container>
);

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

  if (!form) {
    if (session.state === 'unauthenticated') return <FormSignInPrompt />;
    if (session.state === 'unavailable') {
      return (
        <ErrorDialog
          title="サインイン状態を確認できませんでした"
          message="時間をおいてから、このページを再読み込みしてください。"
        />
      );
    }
    return (
      <ErrorDialog
        status={403}
        title="このフォームを閲覧する権限がありません"
        message="ホームに戻ってサインイン中のアカウントを確認してください。正しいアカウントでも閲覧できない場合は、フォームの作成者にお問い合わせください。"
      />
    );
  }

  return (
    <AnswerForm
      questions={form.questions}
      formId={formId}
      title={form.title}
      description={form.description}
      isAuthenticated={isAuthenticated}
      allowTemporaryAnswers={form.settings.allow_temporary_answers}
      restriction={restriction}
      turnstileSiteKey={getTurnstileSiteKey()}
    />
  );
};

export default Home;
