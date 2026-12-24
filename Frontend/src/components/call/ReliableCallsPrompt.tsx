import React from 'react';
import { ConfirmDialog } from '@/components/common';
import {
  ReliableCallsQuestion,
  setReliableCallsPresenter,
} from '@/services/call/callReliability';

interface Pending {
  question: ReliableCallsQuestion;
  resolve: (ok: boolean) => void;
}

/**
 * Shows the "let calls ring when the app is closed" questions from callReliability in the app's
 * themed dialog instead of the plain system alert.
 */
export const ReliableCallsPrompt: React.FC = () => {
  const [pending, setPending] = React.useState<Pending | null>(null);

  React.useEffect(() => {
    let current: Pending | null = null;
    setReliableCallsPresenter(
      (question) =>
        new Promise<boolean>((resolve) => {
          current = { question, resolve };
          setPending(current);
        })
    );
    return () => {
      setReliableCallsPresenter(null);
      // Leaving the screen with a question open counts as "Not now".
      current?.resolve(false);
      current = null;
    };
  }, []);

  const answer = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };

  return (
    <ConfirmDialog
      visible={pending !== null}
      title={pending?.question.title ?? ''}
      message={pending?.question.message ?? ''}
      icon={pending?.question.icon}
      confirmText={pending?.question.confirm}
      cancelText="Not now"
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    />
  );
};
