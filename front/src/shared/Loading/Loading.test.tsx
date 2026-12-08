import { render, screen } from '@testing-library/react';
import { LoadingBlock, LoadingCards, LoadingPage } from './Loading';

it.each([
    ['a block', <LoadingBlock key="block" />],
    ['cards', <LoadingCards key="cards" />],
    ['a page', <LoadingPage key="page" />],
])('announces %s as loading', (_, element) => {
    render(element);

    expect(screen.getByRole('status', { name: 'common.loading' })).toBeInTheDocument();
});

it('lays out as many cards as asked for', () => {
    render(<LoadingCards count={4} />);

    expect(screen.getByRole('status').querySelectorAll('.ant-card')).toHaveLength(4);
});
