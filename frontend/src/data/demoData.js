export const HERO_PREVIEW_POLL = {
  eventCode: 'PULSE26',
  question: 'Which format drives the sharpest engagement in your team sessions?',
  options: [
    { id: 'opt-polls', label: 'Instant multi-choice live polls', votes: 148 },
    { id: 'opt-qa', label: 'Moderated audience Q&A with upvoting', votes: 96 },
    { id: 'opt-quiz', label: 'Timed team trivia & leaderboards', votes: 84 },
    { id: 'opt-vote', label: 'Structured proposal voting', votes: 52 },
  ],
};

export const ILLUSTRATIVE_BENCHMARKS = [
  {
    id: 'participation',
    value: '84%',
    label: 'Illustrative participation rate',
    context: 'Across town halls and workshops',
  },
  {
    id: 'join-speed',
    value: '< 3 sec',
    label: 'Illustrative join time',
    context: 'Via short code or QR scan',
  },
  {
    id: 'questions',
    value: '3.4x',
    label: 'Illustrative Q&A volume',
    context: 'Compared to open-mic formats',
  },
  {
    id: 'completion',
    value: '92%',
    label: 'Illustrative quiz completion',
    context: 'End-to-end session retention',
  },
];

export const SAMPLE_JOIN_EVENTS = [
  {
    code: 'PULSE26',
    title: 'Product Roadmap Town Hall',
    host: 'Elena Rostova · Product Leadership',
    activityType: 'Poll',
    participants: 312,
  },
  {
    code: 'TOWN04',
    title: 'Engineering Architecture Q&A',
    host: 'Marcus Vance · Platform Team',
    activityType: 'Q&A',
    participants: 184,
  },
  {
    code: 'QUIZ88',
    title: 'Design Systems Sprint Trivia',
    host: 'Priya Nair · Design Ops',
    activityType: 'Quiz',
    participants: 96,
  },
];

export const ORGANIZER_DEMO_STATS = [
  {
    id: 'active-events',
    label: 'Active Events',
    value: '4',
    detail: '2 live now · 2 scheduled this week',
  },
  {
    id: 'participants',
    label: 'Total Participants',
    value: '1,284',
    detail: 'Illustrative 30-day attendance',
  },
  {
    id: 'responses',
    label: 'Captured Responses',
    value: '4,910',
    detail: 'Polls, quiz answers & votes',
  },
  {
    id: 'engagement',
    label: 'Avg. Response Rate',
    value: '86%',
    detail: 'Illustrative benchmark',
  },
];

export const INITIAL_ORGANIZER_EVENTS = [
  {
    id: 'evt-1',
    title: 'Q4 Product Roadmap Town Hall',
    code: 'PULSE26',
    activityType: 'Poll',
    status: 'Live',
    participants: 312,
    responses: 289,
    dateLabel: 'Live today · 10:00 AM',
  },
  {
    id: 'evt-2',
    title: 'Engineering Architecture AMA',
    code: 'TOWN04',
    activityType: 'Q&A',
    status: 'Live',
    participants: 184,
    responses: 67,
    dateLabel: 'Live today · 2:30 PM',
  },
  {
    id: 'evt-3',
    title: 'Design Systems Sprint Trivia',
    code: 'QUIZ88',
    activityType: 'Quiz',
    status: 'Scheduled',
    participants: 96,
    responses: 0,
    dateLabel: 'Thu, Dec 10 · 4:00 PM',
  },
  {
    id: 'evt-4',
    title: 'Annual Community Grant Vote',
    code: 'VOTE19',
    activityType: 'Voting',
    status: 'Completed',
    participants: 448,
    responses: 431,
    dateLabel: 'Dec 02 · Closed',
  },
  {
    id: 'evt-5',
    title: 'Campus Innovation Pitch Night',
    code: 'PITCH7',
    activityType: 'Voting',
    status: 'Scheduled',
    participants: 244,
    responses: 0,
    dateLabel: 'Mon, Dec 14 · 6:00 PM',
  },
];

export const INITIAL_PARTICIPANT_EVENTS = [
  {
    id: 'pe-1',
    title: 'Q4 Product Roadmap Town Hall',
    host: 'Elena Rostova',
    code: 'PULSE26',
    activityType: 'Poll',
    scheduleLabel: 'In progress · Ends 11:30 AM',
    status: 'Joined',
    participantCount: 312,
  },
  {
    id: 'pe-2',
    title: 'Engineering Architecture AMA',
    host: 'Marcus Vance',
    code: 'TOWN04',
    activityType: 'Q&A',
    scheduleLabel: 'In progress · Ends 3:30 PM',
    status: 'Joined',
    participantCount: 184,
  },
  {
    id: 'pe-3',
    title: 'Design Systems Sprint Trivia',
    host: 'Priya Nair',
    code: 'QUIZ88',
    activityType: 'Quiz',
    scheduleLabel: 'Thu, Dec 10 · 4:00 PM',
    status: 'Upcoming',
    participantCount: 96,
  },
  {
    id: 'pe-4',
    title: 'Campus Innovation Pitch Night',
    host: 'David Kim',
    code: 'PITCH7',
    activityType: 'Voting',
    scheduleLabel: 'Mon, Dec 14 · 6:00 PM',
    status: 'Upcoming',
    participantCount: 244,
  },
];

export const PARTICIPANT_RECENT_ACTIVITY = [
  {
    id: 'act-1',
    eventTitle: 'Q4 Product Roadmap Town Hall',
    activityType: 'Poll',
    actionSummary: 'Voted on "Priority Q1 Platform Release"',
    timeLabel: '12 mins ago',
  },
  {
    id: 'act-2',
    eventTitle: 'Engineering Architecture AMA',
    activityType: 'Q&A',
    actionSummary: 'Upvoted question on edge caching strategy',
    timeLabel: '48 mins ago',
  },
  {
    id: 'act-3',
    eventTitle: 'Annual Community Grant Vote',
    activityType: 'Voting',
    actionSummary: 'Submitted ranked ballot for 3 finalists',
    timeLabel: 'Dec 02',
  },
  {
    id: 'act-4',
    eventTitle: 'Onboarding Knowledge Check',
    activityType: 'Quiz',
    actionSummary: 'Completed 8/8 questions · Illustrative rank #4',
    timeLabel: 'Nov 28',
  },
];
