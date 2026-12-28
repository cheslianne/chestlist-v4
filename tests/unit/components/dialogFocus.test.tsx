// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfirmDialog } from '@/components/ui';

const Harness: React.FC<{ onConfirm: () => void }> = ({ onConfirm }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Delete Sisig
      </button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete Sisig?"
        description="This cannot be undone."
        confirmLabel="Delete expense"
        onConfirm={onConfirm}
      />
    </>
  );
};

describe('ConfirmDialog (ADR-079)', () => {
  afterEach(cleanup);

  it('starts on Cancel, deletes nothing on Escape, and gives focus back to the opener', async () => {
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);
    const opener = screen.getByRole('button', { name: 'Delete Sisig' });
    opener.focus();
    fireEvent.click(opener);

    const cancel = await screen.findByRole('button', { name: 'Cancel' });
    await waitFor(() => expect(document.activeElement).toBe(cancel));

    fireEvent.keyDown(cancel, { key: 'Escape' });
    await waitFor(() => expect(document.activeElement).toBe(opener));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
