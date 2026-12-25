import { toast } from 'sonner';
import api, { apiErrorMessage } from './api';
import { dataChanged } from './events';

/** "Deleted" with a way back. `undo` is the token the server returned with the delete. */
export function toastWithUndo(message: string, undo: string) {
  toast.success(message, {
    duration: 8000,
    action: {
      label: 'Undo',
      onClick: () => {
        api
          .post('/undo', { token: undo })
          .then(() => {
            toast.success('Back where it was.');
            dataChanged();
          })
          .catch((err) => toast.error(apiErrorMessage(err, 'Couldn’t bring that back.')));
      },
    },
  });
}
