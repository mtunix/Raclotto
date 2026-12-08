import { fireEvent, screen } from '@testing-library/react';
import type { FrameOptionDto } from '../../../api/generated/model';
import { cardFrames } from '../../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../../lib/api/fakeTransport';
import { setTransport, type Transport } from '../../../lib/api/transport';
import type { FrameChoice } from '../../../model/cardFrames';
import { renderRoute } from '../../../testUtils';
import { CardFrameSection } from './CardFrameSection';

let fake: FakeTransport;
let previous: Transport;

beforeEach(() => {
    fake = new FakeTransport();
    previous = setTransport(fake);
});

afterEach(() => {
    setTransport(previous);
});

const frame: FrameChoice = { color: '#ff8800', border_style: 'solid', border_texture: null, border_effect: 'none' };
const swatch = (name: RegExp) => screen.getByRole('button', { name });
const unlocking = (...values: string[]): FrameOptionDto[] =>
    cardFrames.map((option) => (values.includes(option.value) ? { ...option, unlocked: true } : option));

async function renderSection(options: FrameOptionDto[] = cardFrames, onChange = vi.fn()) {
    fake.on('GET', '/auth/me/frames', options);
    renderRoute(<CardFrameSection name="Ada" frame={frame} saving={false} onChange={onChange} />);
    await screen.findByRole('group', { name: 'frame.slot.style' });
    return onChange;
}

it('marks what the frame wears', async () => {
    await renderSection();

    expect(swatch(/frame\.style\.solid/)).toHaveAttribute('aria-pressed', 'true');
    expect(swatch(/frame\.texture\.none/)).toHaveAttribute('aria-pressed', 'true');
    expect(swatch(/frame\.effect\.none/)).toHaveAttribute('aria-pressed', 'true');
    expect(swatch(/frame\.style\.dashed/)).toHaveAttribute('aria-pressed', 'false');
});

it('locks what the user has not unlocked and says what unlocks it', async () => {
    await renderSection();

    expect(swatch(/frame\.style\.dashed/)).toBeDisabled();
    expect(swatch(/frame\.style\.dashed/)).toHaveTextContent('frame.needsLevel');
    expect(swatch(/frame\.texture\.sparkle/)).toBeDisabled();
    expect(swatch(/frame\.texture\.sparkle/)).toHaveTextContent('achievements.pantastic.title');
    expect(swatch(/frame\.texture\.fireworks/)).toHaveTextContent('frame.season.new_year');
});

it('names a season even once unlocked, but no level an unlocked option needed', async () => {
    await renderSection(unlocking('dashed', 'frost'));

    expect(swatch(/frame\.style\.dashed/)).not.toHaveTextContent('frame.needsLevel');
    expect(swatch(/frame\.texture\.frost/)).toHaveTextContent('frame.season.winter');
});

it('chooses an unlocked option, keeping the rest of the frame', async () => {
    const onChange = await renderSection(unlocking('grill', 'aurora'));

    fireEvent.click(swatch(/frame\.texture\.grill/));
    fireEvent.click(swatch(/frame\.effect\.aurora/));

    expect(onChange).toHaveBeenNthCalledWith(1, { ...frame, border_texture: 'grill' });
    expect(onChange).toHaveBeenNthCalledWith(2, { ...frame, border_effect: 'aurora' });
});

it('previews the frame on a card with a highlight', async () => {
    await renderSection();

    expect(screen.getByText('frame.previewPan').closest('.pan-card')).toHaveStyle({ '--frame-color': '#ff8800' });
    expect(screen.getByRole('list', { name: 'panCard.highlights' })).toHaveTextContent('panCard.highlight.top_rated');
});

it('says so when the options cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fake.on('GET', '/auth/me/frames', () => {
        throw Object.assign(new Error('Request failed with status code 500'), { status: 500 });
    });
    renderRoute(<CardFrameSection name="Ada" frame={frame} saving={false} onChange={vi.fn()} />);

    expect(await screen.findByText('frame.loadFailed')).toBeInTheDocument();
});
