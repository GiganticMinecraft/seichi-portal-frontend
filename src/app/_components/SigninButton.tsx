'use client';

import { Alert, Button, Snackbar } from '@mui/material';

import { isFormAnswerPage } from '@/lib/redirect';

import ErrorDialog from './ErrorDialog';
import { useRedirectLogin } from './useRedirectLogin';

export const SigninButton = ({
  children = 'サインイン',
  variant = 'text',
}: {
  children?: string;
  variant?: 'text' | 'contained';
}) => {
  const { errorMessage, isLoggingIn, handleLogin, resetError } =
    useRedirectLogin();

  if (errorMessage && isFormAnswerPage(window.location.pathname)) {
    return (
      <ErrorDialog
        title={errorMessage}
        message="もう一度サインインをお試しください。繰り返し失敗する場合は、時間をおいてからお試しください。"
        onRetry={() => void handleLogin()}
        retryLabel="もう一度サインイン"
        showDiagnostics={false}
      />
    );
  }

  return (
    <>
      <Button
        variant={variant}
        color={variant === 'contained' ? 'primary' : 'inherit'}
        onClick={() => void handleLogin()}
        disabled={isLoggingIn}
      >
        {children}
      </Button>
      <Snackbar
        open={errorMessage !== null}
        autoHideDuration={6000}
        onClose={resetError}
      >
        <Alert onClose={resetError} severity="error" variant="filled">
          {errorMessage}
        </Alert>
      </Snackbar>
    </>
  );
};
