import { useState, useCallback } from 'react';

interface Props {
  onSearch: (query: string) => void;
  resultCount: number;
  total: number;
}

export function TranscriptSearch({ onSearch, resultCount, total }: Props) {
  const [query, setQuery] = useState('');

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    onSearch(query);
  }, [query, onSearch]);

  return (
    <form className="transcript-search" onSubmit={handleSubmit}>
      <input
        type="text"
        className="transcript-search-input"
        placeholder="Search transcript..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <button type="submit" className="transcript-search-btn">Search</button>
      {resultCount > 0 && (
        <span className="transcript-search-count">{resultCount} of {total}</span>
      )}
    </form>
  );
}
