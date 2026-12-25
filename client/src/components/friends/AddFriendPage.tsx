// /add/:code — where invite links and QR codes land. Works signed out and signed in.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import api, { apiErrorMessage } from '@/lib/api';
import { rememberInvite } from './invite';

interface Invite {
  name: string;
  handle: string | null;
}

export function AddFriendPage() {
  const code = useParams().code ?? '';
  const { user, isLoading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api
      .get<Invite>(`/social/invite/${encodeURIComponent(code)}`)
      .then(({ data }) => setInvite(data))
      .catch((err) => setError(apiErrorMessage(err)));
  }, [code]);

  // Kept from the moment they see it, so signing up or logging in from here sends the request afterwards.
  useEffect(() => {
    if (invite && !isLoading && (!user || !user.onboardingCompleted)) rememberInvite(code, invite.name);
  }, [invite, user, isLoading, code]);

  const send = async () => {
    setSending(true);
    try {
      const { data } = await api.post<{ status: string; name: string }>('/social/requests', { code });
      showToast(data.status === 'accepted' ? `You and ${data.name} are friends.` : `Request sent to ${data.name}.`);
      navigate('/friends', { replace: true });
    } catch (err) {
      showToast(apiErrorMessage(err), 'error');
      setSending(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-5 text-text">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        <Logo className="h-8" />
        {error ? (
          <>
            <h1 className="font-display-tight text-2xl">Hmm, that link’s gone quiet</h1>
            <p className="text-sm text-text-2">{error}</p>
            <Button asChild block size="lg">
              <Link to="/">Go to Vireo</Link>
            </Button>
          </>
        ) : !invite || isLoading ? (
          <Skeleton className="h-48 w-full rounded-lg" />
        ) : (
          <>
            <Avatar name={invite.name} size="lg" />
            <div className="flex flex-col gap-2">
              <h1 className="font-display-tight text-2xl leading-tight">{invite.name} invited you to Vireo</h1>
              <p className="text-sm text-text-2">Split bills, track who owes what, and keep the friendship. Vireo never moves your money.</p>
            </div>
            {user?.onboardingCompleted ? (
              <Button block size="lg" loading={sending} onClick={() => void send()}>
                Add {invite.name}
              </Button>
            ) : user ? (
              <Button asChild block size="lg">
                <Link to="/onboarding">Finish setting up</Link>
              </Button>
            ) : (
              <div className="flex w-full flex-col gap-2">
                <Button asChild block size="lg">
                  <Link to="/signup">Create my account</Link>
                </Button>
                <Button asChild block variant="secondary">
                  <Link to="/login">I already have one</Link>
                </Button>
                <p className="text-caption text-text-3">We’ll send your friend request once you’re in. 18+ only.</p>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
