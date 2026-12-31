'use client';

import { Alert, Stack } from '@mui/material';

import type { GetQuestionsResponse } from '@/lib/api-types';
import { formatRestrictionExpiration } from '@/lib/restrictions/expiration';

import type { SubmissionRestriction } from '../_lib/submissionErrors';

import AnswerSubmissionForm from './AnswerSubmissionForm';
import AnswerSubmissionSuccess from './AnswerSubmissionSuccess';
import type { SubmissionState } from './useAnswerSubmission';
import { useAnswerSubmission } from './useAnswerSubmission';

interface Props {
  questions: GetQuestionsResponse;
  formId: string;
  title: string;
  description: string;
  isTemporary: boolean;
  restriction: SubmissionRestriction | null;
  turnstileSiteKey: string | undefined;
}

/**
 * 回答画面から見た entry point。
 * 入力中と送信完了後の画面切り替えだけを持ち、詳細責務は下位へ委譲する。
 */
const AnswerForm = ({
  questions,
  formId,
  title,
  description,
  isTemporary,
  restriction,
  turnstileSiteKey,
}: Props) => {
  const {
    submissionState,
    submitAnswers,
    resetSubmissionState,
    turnstileContainerRef,
  } = useAnswerSubmission(formId, isTemporary, turnstileSiteKey);

  if (submissionState.kind === 'submitted') {
    return <AnswerSubmissionSuccess onReset={resetSubmissionState} />;
  }

  return (
    <Stack spacing={0} sx={{ width: '100%' }}>
      {restriction && (
        <Alert
          severity="error"
          sx={{ width: '100%', maxWidth: 800, mx: 'auto', mb: 2 }}
        >
          <RestrictionMessage restriction={restriction} />
        </Alert>
      )}
      <SubmissionErrorAlert submissionState={submissionState} />
      <AnswerSubmissionForm
        questions={questions}
        title={title}
        description={description}
        isTemporary={isTemporary}
        onSubmitAnswers={submitAnswers}
        disabled={Boolean(restriction)}
        turnstileContainerRef={turnstileContainerRef}
      />
    </Stack>
  );
};

const SubmissionErrorAlert = ({
  submissionState,
}: {
  submissionState: SubmissionState;
}) => {
  if (submissionState.kind !== 'failed') {
    return null;
  }

  const alertSx = { width: '100%', maxWidth: 800, mx: 'auto', mb: 2 };

  switch (submissionState.error.kind) {
    case 'outOfPeriod':
      return (
        <Alert severity="error" sx={alertSx}>
          回答期間が終了しています
        </Alert>
      );
    case 'restricted': {
      const restriction = submissionState.error.restriction;
      return (
        <Alert severity="error" sx={alertSx}>
          {restriction ? (
            <RestrictionMessage restriction={restriction} />
          ) : (
            '現在、回答の投稿が制限されています。'
          )}
        </Alert>
      );
    }
    case 'rateLimited':
      return (
        <Alert severity="warning" sx={alertSx}>
          回答の送信が集中しています。
          {submissionState.error.retryAfter !== undefined
            ? ` ${submissionState.error.retryAfter}秒後に再度お試しください。`
            : '時間をおいて再度お試しください。'}
        </Alert>
      );
    case 'turnstileFailed':
    case 'turnstileUnavailable':
      return (
        <Alert severity="error" sx={alertSx}>
          認証チェックに失敗しました。時間をおいて再度お試しください。
        </Alert>
      );
    case 'unknown':
      return (
        <Alert severity="error" sx={alertSx}>
          回答の送信に失敗しました。時間をおいて再度お試しください。
        </Alert>
      );
  }
};

const RestrictionMessage = ({
  restriction,
}: {
  restriction: SubmissionRestriction;
}) => (
  <>
    現在、回答の投稿が制限されています。
    {restriction.reason && `（理由: ${restriction.reason}）`}
    {restriction.expiration.kind === 'expiresAt' &&
      ` 制限解除予定: ${formatRestrictionExpiration(restriction.expiration)}`}
  </>
);

export default AnswerForm;
