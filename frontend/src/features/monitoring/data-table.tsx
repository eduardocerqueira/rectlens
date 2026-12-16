import { RiArrowLeftSLine, RiArrowRightSLine } from "@remixicon/react"
import {
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
} from "@tanstack/react-table"

import { Button } from "@/components/ui/button"
import {
  Table as UITable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { PAGE_SIZE } from "./use-monitoring"

export const features = tableFeatures({})
export type Columns<T extends RowData> = ColumnDef<typeof features, T>[]

const EMPTY: never[] = []

/** Rows from the server (already paged); the table only renders them. */
export function DataTable<T extends RowData>({
  columns,
  rows,
  total,
  page,
  onPage,
  loading,
}: {
  columns: Columns<T>
  rows: T[] | undefined
  total: number
  page: number
  onPage: (page: number) => void
  loading: boolean
}) {
  const table = useTable({ features, columns, data: rows ?? (EMPTY as T[]) })
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="rounded-lg border">
      <UITable>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder ? null : (
                    <table.FlexRender header={header} />
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id} className="font-mono text-xs">
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
          {!loading && total === 0 && (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="py-8 text-center text-muted-foreground"
              >
                No rows in this window.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </UITable>
      <div className="flex items-center justify-between border-t px-3 py-2 text-xs text-muted-foreground">
        <span>
          {total.toLocaleString()} rows · page {page + 1} of {pages}
        </span>
        <div className="flex gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Previous page"
            disabled={page === 0}
            onClick={() => onPage(page - 1)}
          >
            <RiArrowLeftSLine />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Next page"
            disabled={page + 1 >= pages}
            onClick={() => onPage(page + 1)}
          >
            <RiArrowRightSLine />
          </Button>
        </div>
      </div>
    </div>
  )
}
