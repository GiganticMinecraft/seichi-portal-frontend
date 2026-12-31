'use client';

import { Alert, Button, Snackbar } from '@mui/material';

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
