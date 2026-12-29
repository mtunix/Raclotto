import { useState } from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { EventDto, PanDto } from '../../api/generated/model';
import { events as recorded, ingredientOfTheHour, rollOutcome } from '../../lib/api/__fixtures__/backendResponses';
import { FakeTransport } from '../../lib/api/fakeTransport';
import { setTransport } from '../../lib/api/transport';
import { renderRoute, settle } from '../../testUtils';
import { PanResultModal } from './PanResultModal';

const pan: PanDto = { ...rollOutcome.pan, ingredient_of_the_hour: false };
// Fills reveal before sauces, whatever order the pan lists them in.
const sauceFirst: PanDto = { ...pan, ingredients: [pan.ingredients[2], pan.ingredients[0], pan.ingredients[1]] };

interface HarnessProps {
    initialPan?: PanDto | null;
    hasLeveledUp?: boolean;
    events?: EventDto[];
    onClose?: () => void;
    onRating?: (rating: number) => void;
}

/** The modal as a view uses it: closing it closes it, and the view can reopen it or show another pan. */
function Harness({ initialPan = pan, hasLeveledUp, events, onClose = () => {}, onRating = () => {} }: HarnessProps) {
    const [open, setOpen] = useState(true);
    const [shown, setShown] = useState(initialPan);
    return (
        <>
            <button onClick={() => setOpen(true)}>reopen</button>
            <button onClick={() => setShown({ ...pan, id: pan.id + 1, name: 'Another pan' })}>another</button>
            <PanResultModal
                open={open}
                pan={shown}
                sessionKey="s1"
                rating={0}
                hasLeveledUp={hasLeveledUp}
                events={events}
                onRating={onRating}
                onClose={() => {
                    setOpen(false);
                    onClose();
                }}
            />
        </>
    );
}

const ingredients = () => within(within(dialog()).getByRole('region', { name: 'generate.inThisPan' })).getAllByRole('listitem');

const dialog = () => screen.getByRole('dialog');

function renderModal(props: HarnessProps = {}) {
    renderRoute(<Harness {...props} />);
}

it('shows nothing without a pan', () => {
    renderRoute(<PanResultModal open pan={null} sessionKey="s1" rating={0} onClose={() => {}} onRating={() => {}} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('stands ready, unseen, once the page is idle, so a roll finds it mounted', async () => {
    renderRoute(<PanResultModal open={false} pan={null} sessionKey="s1" rating={0} onClose={() => {}} onRating={() => {}} />);

    await waitFor(() => expect(document.querySelector('.roll-result-modal')).toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it("shows the pan's name and preparation type, and says so after a level-up", () => {
    renderModal({ hasLeveledUp: true });

    expect(within(dialog()).getByText(pan.name as string)).toBeInTheDocument();
    expect(within(dialog()).getByText(pan.preparation_type?.name as string)).toBeInTheDocument();
    expect(within(dialog()).getByText(/level\.leveledUp/)).toBeInTheDocument();
});

it('names an unnamed pan as such and has no level-up banner without one', () => {
    renderModal({ initialPan: { ...pan, name: null } });

    expect(within(dialog()).getByText('common.unnamed')).toBeInTheDocument();
    expect(within(dialog()).queryByText(/level\.leveledUp/)).not.toBeInTheDocument();
});

it('shows the rolled cheese when cheese was rolled', () => {
    renderModal({ initialPan: { ...pan, rolled_cheese: true } });

    expect(within(dialog()).getByRole('meter')).toHaveAttribute('aria-valuenow', String(pan.cheese_level));
});

it('shows no cheese when none was rolled', () => {
    renderModal({ initialPan: { ...pan, rolled_cheese: false } });

    expect(within(dialog()).queryByRole('meter')).not.toBeInTheDocument();
});

it('lists the fills, then the sauces, each with its picture', () => {
    renderModal({ initialPan: sauceFirst });

    expect(ingredients().map((item) => ['Potato', 'Pork', 'Aioli'].find((name) => item.textContent?.includes(name)))).toEqual(['Potato', 'Pork', 'Aioli']);
    for (const item of ingredients()) expect(item.querySelector('svg.roll-result-art')).toBeInTheDocument();
});

it('shows another pan in place of the first', () => {
    renderModal();

    fireEvent.click(screen.getByText('another'));

    expect(within(dialog()).getByText('Another pan')).toBeInTheDocument();
});

it('reports the stars given', () => {
    const onRating = vi.fn();
    renderModal({ onRating });

    const fourthStar = within(dialog()).getAllByRole('radio')[3];
    fireEvent.click(fourthStar.querySelector('.ant-rate-star-second') as HTMLElement);

    expect(onRating).toHaveBeenCalledWith(4);
});

it('closes from its button and its close icon', () => {
    const onClose = vi.fn();
    renderModal({ onClose });

    fireEvent.click(within(dialog()).getByRole('button', { name: 'common.close' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('reopen'));
    fireEvent.click(within(dialog().closest('.ant-modal') as HTMLElement).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
});

it('says that the pan is golden, and nothing of a strike that kept no cheese from it', () => {
    renderModal({ initialPan: { ...pan, highlights: ['golden_pan'], rolled_cheese: false } });

    expect(screen.getByText('generate.goldenPan')).toBeInTheDocument();
    expect(screen.queryByText('generate.cheeseStruck')).not.toBeInTheDocument();
});

it('says that a strike kept the cheese from the pan, whoever rolled it', () => {
    renderModal({ initialPan: { ...pan, rolled_cheese: false, cheese_on_strike: true } });

    expect(screen.getByText('generate.cheeseStruck')).toBeInTheDocument();
});

it('says what the roll set off at the table', () => {
    renderModal({ events: [recorded.find(({ event_type }) => event_type === 'pan_swap')!] });

    expect(within(dialog()).getByText('generate.setOff')).toBeInTheDocument();
    expect(within(dialog()).getByText(/^events\.types\.pan_swap\.message/)).toBeInTheDocument();
});

describe('with the ingredient of the hour in it', () => {
    const withPick: PanDto = { ...pan, ingredient_of_the_hour: true };
    const pick = { ...ingredientOfTheHour, ingredient: { ...ingredientOfTheHour.ingredient!, id: pan.ingredients[0].id } };
    beforeEach(() => {
        setTransport(new FakeTransport().on('GET', '/events/ingredient-of-the-hour', pick));
    });

    it('names it', async () => {
        renderModal({ initialPan: withPick });

        expect(await screen.findByText('ingredientOfTheHour.drawn')).toBeInTheDocument();
    });

    it('names none when this roll picked the next one, which may be in the pan by chance', async () => {
        renderModal({ initialPan: withPick, events: [recorded.find(({ event_type }) => event_type === 'ingredient_of_the_hour')!] });
        await settle();

        expect(screen.getByText('ingredientOfTheHour.inThisPan')).toBeInTheDocument();
        expect(screen.queryByText('ingredientOfTheHour.drawn')).not.toBeInTheDocument();
    });
});
