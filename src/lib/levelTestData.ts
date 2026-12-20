export type CefrCode = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export type LevelTestSkill =
  | 'Grammar'
  | 'Vocabulary'
  | 'Spoken Usage'
  | 'Professional & IELTS';

export interface LevelTestQuestion {
  id: number;
  level: CefrCode;
  weight: number;
  skill: LevelTestSkill;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

export interface LevelTestGoalOption {
  id: 'spoken' | 'interview' | 'ielts' | 'public_speaking';
  label: string;
  description: string;
}

export interface LevelTestEvaluation {
  cefrCode: CefrCode;
  cefrTitle: string;
  rawScore: number;
  totalQuestions: number;
  weightedScore: number;
  maxWeightedScore: number;
  percentage: number;
  summary: string;
  focusAreas: string[];
  recommendedCourse:
    | 'Spoken English'
    | 'Public Speaking'
    | 'IELTS Prep'
    | 'Soft Skills & Interview Prep'
    | 'Job Readiness';
  recommendedBatch: 'A2-Morning' | 'B1-Evening' | 'B2-Advanced' | 'IELTS-Batch';
  skillScores: Array<{
    skill: LevelTestSkill;
    correct: number;
    total: number;
    percentage: number;
  }>;
}

export const LEVEL_TEST_GOALS: LevelTestGoalOption[] = [
  {
    id: 'spoken',
    label: 'Daily Spoken English',
    description: 'Build natural fluency & everyday confidence',
  },
  {
    id: 'interview',
    label: 'Job Interview & Career',
    description: 'HR rounds, workplace emails & corporate clarity',
  },
  {
    id: 'ielts',
    label: 'IELTS / Study Abroad',
    description: 'Higher band speaking, writing & academic vocabulary',
  },
  {
    id: 'public_speaking',
    label: 'Public Speaking & Stage',
    description: 'Presentations, debates & executive presence',
  },
];

export const LEVEL_TEST_QUESTIONS: LevelTestQuestion[] = [
  {
    id: 1,
    level: 'A1',
    weight: 1,
    skill: 'Grammar',
    prompt: 'She ___ to English class every Monday and Wednesday.',
    options: ['go', 'goes', 'going', 'is go'],
    correctIndex: 1,
  },
  {
    id: 2,
    level: 'A1',
    weight: 1,
    skill: 'Vocabulary',
    prompt: 'Excuse me, could you tell me the ___ to the nearest metro station?',
    options: ['way', 'roadwaying', 'line of', 'travel'],
    correctIndex: 0,
  },
  {
    id: 3,
    level: 'A2',
    weight: 1,
    skill: 'Spoken Usage',
    prompt: 'Someone says: "Thanks for helping me today!" What is the most natural reply?',
    options: [
      'Same to you.',
      'No problem, happy to help!',
      'Yes, I am agree.',
      'Please do welcome.',
    ],
    correctIndex: 1,
  },
  {
    id: 4,
    level: 'A2',
    weight: 1,
    skill: 'Grammar',
    prompt: 'We have lived in Ghaziabad ___ 2021.',
    options: ['for', 'from', 'since', 'during'],
    correctIndex: 2,
  },
  {
    id: 5,
    level: 'B1',
    weight: 2,
    skill: 'Spoken Usage',
    prompt: 'In a team meeting, how do you politely disagree with a colleague?',
    options: [
      'You are totally wrong about that.',
      'I see your point, though I look at it slightly differently.',
      'No, listen only to my idea.',
      'That does not make any sense at all.',
    ],
    correctIndex: 1,
  },
  {
    id: 6,
    level: 'B1',
    weight: 2,
    skill: 'Grammar',
    prompt: 'If I ___ more time last weekend, I would have finished the presentation.',
    options: ['have', 'had', 'had had', 'would have'],
    correctIndex: 2,
  },
  {
    id: 7,
    level: 'B2',
    weight: 2,
    skill: 'Vocabulary',
    prompt: 'The manager asked the team to ___ the project timeline so it launches before Diwali.',
    options: ['expedite', 'hesitate', 'postpone', 'diminish'],
    correctIndex: 0,
  },
  {
    id: 8,
    level: 'B2',
    weight: 2,
    skill: 'Professional & IELTS',
    prompt: 'Choose the most concise, professional email opening:',
    options: [
      'I am writing this mail to inform you kindly that I want leave tomorrow.',
      'Please find attached my request for leave tomorrow due to a family appointment.',
      'Tomorrow I cannot come because some urgent personal work came.',
      'Kindly do the needful for giving me holiday on next day.',
    ],
    correctIndex: 1,
  },
  {
    id: 9,
    level: 'C1',
    weight: 3,
    skill: 'Professional & IELTS',
    prompt: 'Which sentence uses inversion correctly for formal emphasis?',
    options: [
      'Rarely we see such steady improvement in a single semester.',
      'Rarely do we see such steady improvement in a single semester.',
      'Rarely we do see such steady improvement in a single semester.',
      'Rarely saw we such steady improvement in a single semester.',
    ],
    correctIndex: 1,
  },
  {
    id: 10,
    level: 'C1',
    weight: 3,
    skill: 'Vocabulary',
    prompt: 'Despite initial skepticism, the pilot program proved remarkably ___ across all three branches.',
    options: ['resilient', 'redundant', 'reluctant', 'reticent'],
    correctIndex: 0,
  },
];

const SKILL_ORDER: LevelTestSkill[] = [
  'Grammar',
  'Vocabulary',
  'Spoken Usage',
  'Professional & IELTS',
];

export function evaluateLevelTest(
  answers: Record<number, number>,
  goalId: LevelTestGoalOption['id'] = 'spoken'
): LevelTestEvaluation {
  let rawScore = 0;
  let weightedScore = 0;
  let maxWeightedScore = 0;

  const skillTotals: Record<LevelTestSkill, { correct: number; total: number }> = {
    Grammar: { correct: 0, total: 0 },
    Vocabulary: { correct: 0, total: 0 },
    'Spoken Usage': { correct: 0, total: 0 },
    'Professional & IELTS': { correct: 0, total: 0 },
  };

  for (const q of LEVEL_TEST_QUESTIONS) {
    maxWeightedScore += q.weight;
    skillTotals[q.skill].total += 1;
    if (answers[q.id] === q.correctIndex) {
      rawScore += 1;
      weightedScore += q.weight;
      skillTotals[q.skill].correct += 1;
    }
  }

  const percentage = maxWeightedScore > 0 ? Math.round((weightedScore / maxWeightedScore) * 100) : 0;

  let cefrCode: CefrCode = 'A1';
  let cefrTitle = 'A1 Beginner';
  let summary =
    'You have a good starting foundation in everyday words and basic sentence patterns. Structured speaking practice will quickly boost your confidence.';
  let focusAreas = [
    'Daily sentence structures (Present, Past & Future)',
    'High-frequency speaking phrases for everyday life',
    'Pronunciation rhythm & overcoming hesitation',
  ];
  let defaultBatch: LevelTestEvaluation['recommendedBatch'] = 'A2-Morning';

  if (percentage >= 85) {
    cefrCode = 'C1';
    cefrTitle = 'C1 Advanced';
    summary =
      'Strong command of nuanced vocabulary, grammar, and professional tone. Focus on persuasive storytelling, executive presence, and high-band precision.';
    focusAreas = [
      'Executive presentations & persuasive debate framing',
      'High-band IELTS / C1 idiomatic fluency & cohesion',
      'Tone modulation for leadership & high-stakes meetings',
    ];
    defaultBatch = goalId === 'ielts' ? 'IELTS-Batch' : 'B2-Advanced';
  } else if (percentage >= 68) {
    cefrCode = 'B2';
    cefrTitle = 'B2 Upper-Intermediate';
    summary =
      'You communicate clearly in most familiar and workplace situations. Refining collocations, conciseness, and formal structures will take you to fluent mastery.';
    focusAreas = [
      'Crisp workplace communication & email polish',
      'Natural collocations & eliminating filler words',
      'Handling complex interview & IELTS Part 3 prompts',
    ];
    defaultBatch = goalId === 'ielts' ? 'IELTS-Batch' : 'B2-Advanced';
  } else if (percentage >= 46) {
    cefrCode = 'B1';
    cefrTitle = 'B1 Intermediate';
    summary =
      'You understand core English well and can express ideas, though accuracy and spontaneous fluency dip under pressure. Guided roleplays will unlock fast progress.';
    focusAreas = [
      'Thinking directly in English without translating',
      'Conditionals, tenses & polite disagreement phrases',
      'Timed impromptu speaking rounds & storytelling',
    ];
    defaultBatch = goalId === 'ielts' ? 'IELTS-Batch' : 'B1-Evening';
  } else if (percentage >= 26) {
    cefrCode = 'A2';
    cefrTitle = 'A2 Elementary';
    summary =
      'You know key basics and everyday vocabulary. Consistent speaking drills and core grammar frameworks will help you build full, confident conversations.';
    focusAreas = [
      'Core verb tenses (since/for, simple vs continuous)',
      'Everyday conversation starters & polite responses',
      'Expanding active vocabulary for work & college',
    ];
    defaultBatch = 'A2-Morning';
  }

  let recommendedCourse: LevelTestEvaluation['recommendedCourse'] = 'Spoken English';
  if (goalId === 'ielts') {
    recommendedCourse = 'IELTS Prep';
  } else if (goalId === 'public_speaking') {
    recommendedCourse = 'Public Speaking';
  } else if (goalId === 'interview') {
    recommendedCourse = cefrCode === 'A1' || cefrCode === 'A2' ? 'Job Readiness' : 'Soft Skills & Interview Prep';
  } else if (cefrCode === 'C1') {
    recommendedCourse = 'Public Speaking';
  }

  const skillScores = SKILL_ORDER.map((skill) => {
    const entry = skillTotals[skill];
    const pct = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
    return {
      skill,
      correct: entry.correct,
      total: entry.total,
      percentage: pct,
    };
  });

  return {
    cefrCode,
    cefrTitle,
    rawScore,
    totalQuestions: LEVEL_TEST_QUESTIONS.length,
    weightedScore,
    maxWeightedScore,
    percentage,
    summary,
    focusAreas,
    recommendedCourse,
    recommendedBatch: defaultBatch,
    skillScores,
  };
}
