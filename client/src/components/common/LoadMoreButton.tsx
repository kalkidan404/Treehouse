import { Button } from '../ui/Button';

interface LoadMoreButtonProps {
  onLoadMore: () => void;
  isLoading: boolean;
  hasMore: boolean;
  label?: string;
}

export function LoadMoreButton({
  onLoadMore,
  isLoading,
  hasMore,
  label = 'Load more books',
}: LoadMoreButtonProps) {
  if (!hasMore) return null;
  return (
    <div className="flex justify-center pt-6">
      <Button
        variant="outline"
        size="md"
        onClick={onLoadMore}
        loading={isLoading}
        disabled={isLoading}
      >
        {label}
      </Button>
    </div>
  );
}
