import React, { useCallback, useEffect, useState } from 'react';
import { Calculator, Trash2, Vote } from 'lucide-react';
import { apiGet, apiPost, formatRelativeTime, peekCache } from '../api';
import { useSession } from '../context/SessionContext';
import { navigate } from '../router';
import type { WflPost } from '../types';
import { FlowButton } from '../components/ui/FlowButton';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { TextBlockAnimation } from '../components/ui/TextBlockAnimation';

export function WflPage() {
  const { session, signInWithDiscord, notify } = useSession();
  const cached = peekCache<WflPost[]>('/wfl');
  const [posts, setPosts] = useState<WflPost[]>(cached || []);
  const [loading, setLoading] = useState(!cached);

  const params = new URLSearchParams(window.location.search);
  const [giveSummary, setGiveSummary] = useState(params.get('give') || '');
  const [getSummary, setGetSummary] = useState(params.get('get') || '');
  const [giveTotal, setGiveTotal] = useState(params.get('gt') || '');
  const [getTotal, setGetTotal] = useState(params.get('rt') || '');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setPosts(await apiGet<WflPost[]>('/wfl'));
    } catch {
      // Non-destructive
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitPost = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiPost('/wfl', {
        giveSummary: giveSummary.trim(),
        getSummary: getSummary.trim(),
        giveTotal: Number(giveTotal) || 0,
        getTotal: Number(getTotal) || 0,
        note: note.trim(),
      });
      setGiveSummary('');
      setGetSummary('');
      setGiveTotal('');
      setGetTotal('');
      setNote('');
      notify('Published to Community W/F/L feed!', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not post trade.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const castVote = async (postId: number, vote: 'win' | 'fair' | 'loss') => {
    if (!session?.user) {
      notify('Sign in with Discord to vote on W/F/L trades.', 'info');
      return;
    }
    try {
      await apiPost(`/wfl/${postId}/vote`, { vote });
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not record vote.', 'error');
    }
  };

  const deletePost = async (postId: number) => {
    try {
      await apiPost(`/wfl/${postId}/delete`, {});
      notify('Post removed.', 'info');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not remove post.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <TextBlockAnimation className="text-3xl font-black text-[#FAF3E6]">
            Community W / F / L Feed
          </TextBlockAnimation>
          <p className="mt-1 text-sm text-[#BCA88E]">
            Ask BananaSMP traders whether a deal is a <strong className="text-[#5fd38a]">Win</strong>, <strong className="text-[#F4D9A0]">Fair</strong>, or <strong className="text-[#ff6b5e]">Loss</strong> before you trade.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/calculator')}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F4D9A0]/30 bg-[#211912] px-4 py-2 text-xs font-bold text-[#F4D9A0] hover:border-[#F4D9A0]"
        >
          <Calculator className="h-3.5 w-3.5" /> Build in 3D Calculator
        </button>
      </div>

      {/* Create W/F/L Poll */}
      <SpotlightCard className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#F4D9A0]">
          <Vote className="h-4 w-4 text-[#C8792C]" />
          <span>Post a Trade for Community Voting</span>
        </div>

        {!session?.user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F4D9A0]/15 bg-[#16110c] p-4 text-xs text-[#BCA88E]">
            <span>Sign in with Discord to post a W/F/L trade or vote on other players&apos; deals.</span>
            <FlowButton text="Sign in with Discord" onClick={() => void signInWithDiscord()} className="!py-2 !px-4 !text-xs" />
          </div>
        ) : (
          <form onSubmit={submitPost} className="grid gap-3 sm:grid-cols-12 text-xs">
            <input
              required
              minLength={2}
              maxLength={300}
              value={giveSummary}
              onChange={e => setGiveSummary(e.target.value)}
              placeholder="You give (e.g. 4x Compressed Coin)"
              className="sm:col-span-4 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]"
            />
            <input
              type="number"
              min={0}
              step="any"
              value={giveTotal}
              onChange={e => setGiveTotal(e.target.value)}
              placeholder="Give CC"
              className="mono-num sm:col-span-2 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#F4D9A0]"
            />
            <input
              required
              minLength={2}
              maxLength={300}
              value={getSummary}
              onChange={e => setGetSummary(e.target.value)}
              placeholder="You get (e.g. 1x Elytra)"
              className="sm:col-span-4 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]"
            />
            <input
              type="number"
              min={0}
              step="any"
              value={getTotal}
              onChange={e => setGetTotal(e.target.value)}
              placeholder="Get CC"
              className="mono-num sm:col-span-2 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#F4D9A0]"
            />
            <input
              maxLength={240}
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Optional context (enchants, urgency, etc.)"
              className="sm:col-span-9 rounded-xl border border-[#F4D9A0]/20 bg-[#16110c] px-3 py-2 text-[#FAF3E6]"
            />
            <div className="sm:col-span-3 flex justify-end">
              <FlowButton text={submitting ? 'Posting…' : 'Post W/F/L'} type="submit" disabled={submitting} className="w-full !py-2 !text-xs" />
            </div>
          </form>
        )}
      </SpotlightCard>

      {/* Feed */}
      {loading ? (
        <div className="h-48 animate-pulse rounded-3xl bg-[#211912]" />
      ) : posts.length === 0 ? (
        <SpotlightCard className="p-10 text-center space-y-2">
          <h2 className="text-base font-bold text-[#FAF3E6]">No W/F/L polls yet</h2>
          <p className="text-xs text-[#BCA88E]">Build a trade in the 3D Calculator and click &ldquo;Post to W/F/L&rdquo; to get community feedback.</p>
        </SpotlightCard>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {posts.map(post => {
            const totalVotes = post.wins + post.fairs + post.losses;
            const pct = (n: number) => (totalVotes > 0 ? Math.round((n / totalVotes) * 100) : 0);
            const canDelete = session?.user && (session.user.role === 'admin' || session.user.id === post.author_id);

            return (
              <SpotlightCard key={post.id} className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs text-[#BCA88E]">
                  <span>
                    Posted by <strong className="text-[#F4D9A0]">{post.author_ign}</strong> · {formatRelativeTime(post.created)}
                  </span>
                  {canDelete && (
                    <button type="button" onClick={() => void deletePost(post.id)} aria-label="Delete poll" className="text-[#ff6b5e] hover:opacity-80">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl border border-[#ff6b5e]/25 bg-[#16110c] p-3">
                    <div className="font-bold uppercase tracking-wider text-[#ff6b5e] text-[10px]">Gives</div>
                    <div className="mt-1 font-semibold text-[#FAF3E6]">{post.give_summary}</div>
                    {post.give_total > 0 && <div className="mono-num mt-1 text-[#F4D9A0]">{post.give_total.toLocaleString()} CC</div>}
                  </div>
                  <div className="rounded-xl border border-[#5fd38a]/25 bg-[#16110c] p-3">
                    <div className="font-bold uppercase tracking-wider text-[#5fd38a] text-[10px]">Gets</div>
                    <div className="mt-1 font-semibold text-[#FAF3E6]">{post.get_summary}</div>
                    {post.get_total > 0 && <div className="mono-num mt-1 text-[#F4D9A0]">{post.get_total.toLocaleString()} CC</div>}
                  </div>
                </div>

                {post.note && <p className="text-xs text-[#E6D5BC]">“{post.note}”</p>}

                {/* Vote Bar */}
                <div className="space-y-2">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#16110c]">
                    {post.wins > 0 && <div style={{ width: `${pct(post.wins)}%` }} className="bg-[#5fd38a]" />}
                    {post.fairs > 0 && <div style={{ width: `${pct(post.fairs)}%` }} className="bg-[#F4D9A0]" />}
                    {post.losses > 0 && <div style={{ width: `${pct(post.losses)}%` }} className="bg-[#ff6b5e]" />}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    {(
                      [
                        ['win', 'Win', post.wins, 'border-[#5fd38a]/40 text-[#5fd38a]', 'bg-[#5fd38a] text-[#16110c]'],
                        ['fair', 'Fair', post.fairs, 'border-[#F4D9A0]/40 text-[#F4D9A0]', 'bg-[#F4D9A0] text-[#16110c]'],
                        ['loss', 'Loss', post.losses, 'border-[#ff6b5e]/40 text-[#ff6b5e]', 'bg-[#ff6b5e] text-[#16110c]'],
                      ] as const
                    ).map(([kind, label, count, idle, active]) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => void castVote(post.id, kind)}
                        className={`rounded-xl border py-1.5 font-bold transition ${
                          post.myVote === kind ? active : `${idle} bg-[#16110c] hover:bg-white/5`
                        }`}
                      >
                        {label} · {count} ({pct(count)}%)
                      </button>
                    ))}
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
