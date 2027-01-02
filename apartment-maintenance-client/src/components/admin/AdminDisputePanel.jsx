import { useState } from "react";
import useFetch from "../../hooks/useFetch";
import useDebounce from "../../hooks/useDebounce";
import { Card, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Select, Skeleton } from "../ui";
import DisputeCard from "../shared/DisputeCard";

export default function AdminDisputePanel() {
  const [filters, setFilters] = useState({ status: "", search: "", page: 1 });
  const search = useDebounce(filters.search);
  const { data, error, reload } = useFetch("/disputes", { ...filters, search, limit: 10 });
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));

  return (
    <>
      <PageHeader title="Disputes" subtitle="Review, comment on and settle disputes between residents" />
      <div className="toolbar">
        <SearchInput value={filters.search} onChange={set("search")} placeholder="Search description or flat" />
        <Select label="Status" all="All statuses" value={filters.status} onChange={set("status")} options={["Open", "In Review", "Resolved", "Rejected"]} />
      </div>
      {error && <ErrorState message={error} onRetry={reload} />}
      {!data && !error && <Skeleton />}
      {data?.disputes.length === 0 && <Card><EmptyState title="No disputes found" /></Card>}
      {data?.disputes.map((d) => <DisputeCard key={d._id} dispute={d} admin onChanged={reload} />)}
      <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
    </>
  );
}
