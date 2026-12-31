import { expect, it, vi } from 'vitest';

import { LandingContent } from '@/app/(public)/_components/LandingContent';

import { renderWithProviders, screen } from './render';

const { searchParams } = vi.hoisted(() => ({ searchParams: vi.fn() }));
vi.mock('next/navigation', () => ({ useSearchParams: searchParams }));
vi.mock('@/app/(public)/_components/useLandingLogin', () => ({
  useLandingLogin: () => ({ isLoggingIn: false, isProcessing: false }),
}));

it.each([
  ['/forms/example?from=link', true],
  ['/forms/example/answers', false],
  ['', false],
] as const)(
  '復帰先が回答ページのときだけサインインの理由を表示する (%s)',
  (target, showMessage) => {
    searchParams.mockReturnValue(
      new URLSearchParams(target ? { redirectTo: target } : {})
    );
    renderWithProviders(
      <LandingContent publicForms={[]} turnstileSiteKey={undefined} />
    );
    const message = screen.queryByText(
      'このフォームを閲覧するにはサインインが必要です。'
    );
    if (showMessage) expect(message).toBeVisible();
    else expect(message).not.toBeInTheDocument();
  }
);
