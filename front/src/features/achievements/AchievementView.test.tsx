import { render, screen, waitFor, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import i18n from '../../i18n';
import type { AchievementStatusDto } from '../../api/generated/model';
import { achievementStatuses } from '../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../lib/api/transport';
import { achievementTitle } from '../../shared/achievementText';
import { AchievementView } from './AchievementView';

let fake: FakeTransport;
let previous: Transport;

beforeEach(async () => {
    await i18n.changeLanguage('de');
    fake = new FakeTransport();
    previous = setTransport(fake);
});

afterEach(() => {
    setTransport(previous);
});

function renderView(statuses: AchievementStatusDto[]) {
    fake.on('GET', '/achievements', statuses);
    // A cache of its own per render, so each test fetches.
    return render(
        <SWRConfig value={{ provider: () => new Map() }}>
            <AchievementView />
        </SWRConfig>,
    );
}

const [unlocked, inProgress] = achievementStatuses;
const title = (achievement: AchievementStatusDto) => achievementTitle(achievement, (key) => key);

it('shows every achievement the backend lists', async () => {
    renderView(achievementStatuses);

    await waitFor(() => expect(screen.getByText(title(unlocked))).toBeInTheDocument());
    for (const achievement of achievementStatuses.filter((a) => !a.hidden)) {
        expect(screen.getByText(title(achievement))).toBeInTheDocument();
    }
    expect(fake.requests).toEqual([{ method: 'GET', path: '/achievements', query: undefined, body: undefined }]);
});

const group = (state: string) => screen.getByRole('region', { name: new RegExp(`achievement\\.groups\\.${state}`) });

it('groups the unlocked, the open furthest along first, and the hidden, and sums up what is unlocked', async () => {
    const untouched = { ...inProgress, id: 99, key: null, progress: null };
    const hidden = { ...inProgress, id: 98, hidden: true };
    renderView([untouched, hidden, inProgress, unlocked]);

    await waitFor(() => expect(screen.getByText(title(unlocked))).toBeInTheDocument());
    expect(within(group('unlocked')).getByText(title(unlocked))).toBeInTheDocument();
    const open = within(group('open')).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(open).toEqual([title(inProgress), title(untouched)]);
    expect(within(group('hidden')).getByText('achievement.hiddenTitle')).toBeInTheDocument();
    expect(screen.getByText('achievement.summaryCount')).toBeInTheDocument();
});

it('shows the progress of an open achievement once, and none before there is any', async () => {
    renderView([inProgress, { ...inProgress, id: 99, key: null, progress: 0 }]);

    await waitFor(() => expect(screen.getAllByRole('progressbar')).toHaveLength(2));
    expect(inProgress.progress).toBe(0.5);
    expect(screen.getAllByText(/^50\s%$/)).toHaveLength(1);
});

it('hides the title and description of hidden achievements', async () => {
    renderView([{ ...inProgress, hidden: true }]);

    await waitFor(() => expect(screen.getByText('achievement.hiddenTitle')).toBeInTheDocument());
    expect(screen.getByText('achievement.hiddenHint')).toBeInTheDocument();
    expect(screen.queryByText(title(inProgress))).not.toBeInTheDocument();
});

it('says so when there are none', async () => {
    renderView([]);

    await waitFor(() => expect(screen.getByText('achievement.noAchievements')).toBeInTheDocument());
});
