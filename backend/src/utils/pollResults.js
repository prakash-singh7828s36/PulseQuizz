import PollVote from '../models/PollVote.js';

export async function calculatePollResults(poll) {
  const [aggregation] = await PollVote.aggregate([
    { $match: { pollId: poll._id } },
    {
      $facet: {
        summary: [{ $count: 'totalVotes' }],
        optionCounts: [
          { $unwind: '$selectedOptions' },
          { $group: { _id: '$selectedOptions', count: { $sum: 1 } } },
        ],
      },
    },
  ]);

  const totalVotes = aggregation?.summary?.[0]?.totalVotes || 0;
  const countsMap = new Map(
    (aggregation?.optionCounts || []).map((entry) => [entry._id, entry.count]),
  );

  let totalSelections = 0;
  const options = poll.options.map((text, index) => {
    const votes = countsMap.get(index) || 0;
    totalSelections += votes;
    const percentage =
      totalVotes > 0 ? Number(((votes / totalVotes) * 100).toFixed(1)) : 0;

    return {
      index,
      text,
      votes,
      percentage,
    };
  });

  const maxVotes = options.reduce((max, opt) => (opt.votes > max ? opt.votes : max), 0);
  const winners =
    totalVotes > 0 && maxVotes > 0
      ? options.filter((opt) => opt.votes === maxVotes)
      : [];

  return {
    pollId: poll._id.toString(),
    eventId: poll.eventId.toString(),
    totalVotes,
    participationCount: totalVotes,
    totalSelections,
    options,
    winningOption: winners[0] || null,
    winningOptions: winners,
    isTie: winners.length > 1,
  };
}

export function formatPoll(poll, extra = {}) {
  return {
    id: poll._id.toString(),
    eventId:
      typeof poll.eventId === 'object' && poll.eventId?._id
        ? poll.eventId._id.toString()
        : poll.eventId.toString(),
    organizerId:
      typeof poll.organizerId === 'object' && poll.organizerId?._id
        ? poll.organizerId._id.toString()
        : poll.organizerId.toString(),
    question: poll.question,
    options: poll.options,
    status: poll.status,
    allowMultipleAnswers: Boolean(poll.allowMultipleAnswers),
    showResults: Boolean(poll.showResults),
    startsAt: poll.startsAt || null,
    endsAt: poll.endsAt || null,
    createdAt: poll.createdAt,
    updatedAt: poll.updatedAt,
    ...extra,
  };
}
