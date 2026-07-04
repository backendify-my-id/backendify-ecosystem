import React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

interface DataTableProps<T> {
  columns: {
    header: string;
    accessorKey: keyof T | string;
    cell?: (row: T) => React.ReactNode;
  }[];
  data: T[];
  searchPlaceholder?: string;
  onSearch?: (value: string) => void;
}

export function DataTable<T>({
  columns,
  data,
  searchPlaceholder = "Search records...",
  onSearch,
}: DataTableProps<T>) {
  return (
    <div className="space-y-4">
      {onSearch && (
        <input
          type="text"
          placeholder={searchPlaceholder}
          onChange={(e) => onSearch(e.target.value)}
          className="w-full max-w-sm h-9 px-3 rounded-lg border border-border/80 bg-background text-xs outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
        />
      )}
      <div className="rounded-xl border border-border/80 bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((col, idx) => (
                <TableHead key={idx}>{col.header}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.length > 0 ? (
              data.map((row, rowIdx) => (
                <TableRow key={rowIdx}>
                  {columns.map((col, colIdx) => (
                    <TableCell key={colIdx}>
                      {col.cell
                        ? col.cell(row)
                        : (row[col.accessorKey as keyof T] as unknown as React.ReactNode)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center h-24 text-muted-foreground">
                  No data found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
