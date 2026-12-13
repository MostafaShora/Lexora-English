import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PronunciationService } from '../../core/services/pronunciation.service';
import { ReviewPersistenceError } from '../../core/services/review-repository';
import { UiPreferencesService } from '../../core/services/ui-preferences.service';
import { ReviewSession, ReviewStatistics } from './models/review.model';
import { Review } from './review';
import { ReviewService } from './review.service';

const initialStatistics: ReviewStatistics = {
  eligibleCardCount: 3,
  dueCardCount: 2,
  reviewsToday: 5,
  nextDueAt: '2026-12-13T10:00:00.000Z',
};

const reviewServiceMock = {
  getStatistics: vi.fn(),
  startSession: vi.fn(),
  recordRating: vi.fn(),
  closeSession: vi.fn(),
};

const pronunciationServiceMock = {
  speakEnglish: vi.fn().mockReturnValue(false),
};

function createSession(wordIds: number[]): ReviewSession {
  return {
    id: 'review-session-test',
    ownerId: null,
    startedAt: '2026-12-13T10:00:00.000Z',
    wordIds,
    processedWordIds: [],
  };
}

function setLearnedWords(wordIds: number[]): void {
  localStorage.setItem('lexora-vocabulary-state', JSON.stringify({
    savedWordIds: [],
    learnedWordIds: wordIds,
    learnedToday: 0,
    dailyGoal: 10,
    progressDate: '2026-12-13',
  }));
}

async function createFixture(): Promise<{
  fixture: ComponentFixture<Review>;
  component: Review;
}> {
  await TestBed.configureTestingModule({
    imports: [Review],
    providers: [
      provideRouter([]),
      { provide: ReviewService, useValue: reviewServiceMock },
      { provide: PronunciationService, useValue: pronunciationServiceMock },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(Review);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance };
}

function findButton(host: HTMLElement, label: string): HTMLButtonElement {
  const button = [...host.querySelectorAll('button')]
    .find((candidate) => candidate.textContent?.includes(label));
  if (!button) throw new Error(`Could not find button "${label}".`);
  return button;
}

async function clickAndWait(fixture: { detectChanges(): void; whenStable(): Promise<unknown> }, button: HTMLButtonElement): Promise<void> {
  button.click();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('Review UI', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('lexora-language', 'en');
    setLearnedWords([1, 2, 3]);
    reviewServiceMock.getStatistics.mockReset().mockResolvedValue(initialStatistics);
    reviewServiceMock.startSession.mockReset().mockResolvedValue(createSession([1, 2]));
    reviewServiceMock.recordRating.mockReset().mockResolvedValue({});
    reviewServiceMock.closeSession.mockReset();
    pronunciationServiceMock.speakEnglish.mockReset().mockReturnValue(false);
  });

  it('shows review overview statistics from the Review Service', async () => {
    const { fixture } = await createFixture();
    const values = [...fixture.nativeElement.querySelectorAll('article strong')]
      .map((element: Element) => element.textContent?.trim());

    expect(reviewServiceMock.getStatistics).toHaveBeenCalledWith([1, 2, 3]);
    expect(values.slice(0, 3)).toEqual(['2', '5', '3']);
  });

  it('shows an empty state and Vocabulary action when no words are learned', async () => {
    setLearnedWords([]);
    reviewServiceMock.getStatistics.mockResolvedValue({
      eligibleCardCount: 0,
      dueCardCount: 0,
      reviewsToday: 0,
      nextDueAt: null,
    });
    const { fixture } = await createFixture();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('No learned words yet');
    expect(host.querySelector('a[href="/learn"]')).not.toBeNull();
    expect(host.textContent).not.toContain('Start Review');
  });

  it('surfaces learned IDs that no longer have vocabulary records without scheduling them', async () => {
    setLearnedWords([999]);
    reviewServiceMock.getStatistics.mockResolvedValue({
      eligibleCardCount: 0,
      dueCardCount: 0,
      reviewsToday: 0,
      nextDueAt: null,
    });
    const { fixture } = await createFixture();

    expect(reviewServiceMock.getStatistics).toHaveBeenCalledWith([]);
    expect(fixture.nativeElement.textContent).toContain('Some learned words are no longer available');
    expect(fixture.nativeElement.textContent).toContain('No learned words yet');
  });

  it('shows the next review time when learned words are not due', async () => {
    reviewServiceMock.getStatistics.mockResolvedValue({
      ...initialStatistics,
      dueCardCount: 0,
      nextDueAt: '2026-12-14T10:00:00.000Z',
    });
    const { fixture } = await createFixture();

    expect(fixture.nativeElement.textContent).toContain('You are all caught up');
    expect(fixture.nativeElement.textContent).not.toContain('Start Review');
  });

  it('handles review data load failures and offers retry', async () => {
    reviewServiceMock.getStatistics.mockRejectedValueOnce(new Error('invalid review state'));
    const { fixture } = await createFixture();

    expect(fixture.nativeElement.textContent).toContain('Review data could not be loaded');
    reviewServiceMock.getStatistics.mockResolvedValue(initialStatistics);
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Try again'));
    expect(fixture.nativeElement.textContent).toContain('Start Review');
  });

  it('distinguishes local persistence failure from review data errors', async () => {
    reviewServiceMock.getStatistics.mockRejectedValueOnce(new ReviewPersistenceError());
    const { fixture } = await createFixture();

    expect(fixture.nativeElement.textContent).toContain('could not be saved to this device');
    expect(fixture.nativeElement.textContent).not.toContain('Review data could not be loaded');
  });

  it('starts a session and hides the answer until requested', async () => {
    const { fixture } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Resilient');
    expect(host.textContent).not.toContain('قادر على التعافي');
    expect(host.textContent).not.toContain('Able to recover quickly');
    expect(host.querySelector('h1[dir="ltr"]')?.textContent?.trim()).toBe('Resilient');
    expect(findButton(host, 'Show Answer')).toBeTruthy();

    await clickAndWait(fixture, findButton(host, 'Show Answer'));
    expect(host.textContent).toContain('قادر على التعافي');
    expect(host.textContent).toContain('Able to recover quickly');
    expect(host.textContent).toContain('The team remained resilient');
    expect(host.textContent).toContain('ظل الفريق مرناً');
  });

  it('shows a graceful message when browser pronunciation is unavailable', async () => {
    const { fixture } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));
    const audioButton = fixture.nativeElement.querySelector('button[aria-label="Play pronunciation"]');
    if (!audioButton) throw new Error('Pronunciation control was not rendered.');
    await clickAndWait(fixture, audioButton);

    expect(pronunciationServiceMock.speakEnglish).toHaveBeenCalledWith('Resilient');
    expect(fixture.nativeElement.textContent).toContain('Pronunciation is unavailable');
  });

  it('keeps vocabulary English LTR when the interface is Arabic RTL', async () => {
    const { fixture } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));
    TestBed.inject(UiPreferencesService).setLanguage('ar');
    fixture.detectChanges();

    expect(document.documentElement.dir).toBe('rtl');
    expect(fixture.nativeElement.textContent).toContain('أظهر الإجابة');
    expect(fixture.nativeElement.querySelector('h1[dir="ltr"]')?.textContent?.trim()).toBe('Resilient');

    await clickAndWait(fixture, findButton(fixture.nativeElement, 'أظهر الإجابة'));
    expect(fixture.nativeElement.querySelector('p[dir="rtl"]')?.textContent).toContain('مرن');
    const englishText = [...fixture.nativeElement.querySelectorAll('p[dir="ltr"]')]
      .map((paragraph: Element) => paragraph.textContent)
      .join(' ');
    expect(englishText).toContain('Able to recover quickly');
  });

  it('records each of the four ratings and shows a session summary', async () => {
    reviewServiceMock.startSession.mockResolvedValue(createSession([1, 2, 3, 4]));
    const { fixture } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));

    for (const rating of ['Again', 'Hard', 'Good', 'Easy']) {
      await clickAndWait(fixture, findButton(fixture.nativeElement, 'Show Answer'));
      const progress = fixture.nativeElement.querySelector('[role="progressbar"]');
      expect(progress?.getAttribute('aria-valuenow')).toBe(String(
        reviewServiceMock.recordRating.mock.calls.length,
      ));
      await clickAndWait(fixture, findButton(fixture.nativeElement, rating));
    }

    expect(reviewServiceMock.recordRating.mock.calls.map((call) => call[2]))
      .toEqual(['again', 'hard', 'good', 'easy']);
    expect(fixture.nativeElement.textContent).toContain('Session Complete');
    expect(fixture.nativeElement.textContent).toContain('Words reviewed');
    expect(reviewServiceMock.closeSession).toHaveBeenCalledWith('review-session-test');
  });

  it('prevents empty or overlapping sessions from starting', async () => {
    const { fixture } = await createFixture();
    const startButton = findButton(fixture.nativeElement, 'Start Review');

    startButton.click();
    startButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(reviewServiceMock.startSession).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('Resilient');
  });

  it('does not enter a session when the Review Service returns no due cards', async () => {
    reviewServiceMock.startSession.mockResolvedValue(createSession([]));
    const { fixture } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));

    expect(fixture.nativeElement.querySelector('[role="progressbar"]')).toBeNull();
    expect(reviewServiceMock.startSession).toHaveBeenCalledTimes(1);
  });

  it('confirms before discarding an unfinished session', async () => {
    const { fixture } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Exit session'));
    expect(fixture.nativeElement.querySelector('[role="alertdialog"]')).not.toBeNull();

    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Continue reviewing'));
    expect(fixture.nativeElement.querySelector('[role="alertdialog"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Resilient');

    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Exit session'));
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Leave session'));
    expect(fixture.nativeElement.textContent).toContain('Start Review');
    expect(reviewServiceMock.recordRating).not.toHaveBeenCalled();
    expect(reviewServiceMock.closeSession).toHaveBeenCalledWith('review-session-test');
  });

  it('does not advance or mark a word reviewed when persistence fails', async () => {
    reviewServiceMock.recordRating
      .mockRejectedValueOnce(new ReviewPersistenceError())
      .mockResolvedValueOnce({});
    const { fixture } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));
    const host = fixture.nativeElement as HTMLElement;

    await clickAndWait(fixture, findButton(host, 'Show Answer'));
    await clickAndWait(fixture, findButton(host, 'Again'));
    expect(host.textContent).toContain('could not be saved to this device');
    expect(host.textContent).toContain('1 / 2');
    expect(host.textContent).toContain('Resilient');

    await clickAndWait(fixture, findButton(host, 'Again'));
    expect(host.textContent).toContain('2 / 2');
    expect(host.textContent).toContain('Curiosity');
  });

  it('prevents duplicate rating submissions while a save is in flight', async () => {
    let resolveReview: (() => void) | undefined;
    reviewServiceMock.recordRating.mockReturnValue(new Promise((resolve) => {
      resolveReview = () => resolve({});
    }));
    const { fixture } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Show Answer'));
    const again = findButton(fixture.nativeElement, 'Again');

    again.click();
    fixture.detectChanges();
    again.click();

    expect(reviewServiceMock.recordRating).toHaveBeenCalledTimes(1);
    expect(again.disabled).toBe(true);
    resolveReview?.();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('2 / 2');
  });

  it('confirms route exit and leaves saved review results intact', async () => {
    const { fixture, component } = await createFixture();
    await clickAndWait(fixture, findButton(fixture.nativeElement, 'Start Review'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    expect(component.canDeactivate()).toBe(false);
    expect(reviewServiceMock.closeSession).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    expect(component.canDeactivate()).toBe(true);
    expect(reviewServiceMock.closeSession).toHaveBeenCalledWith('review-session-test');
    confirm.mockRestore();
  });
});
