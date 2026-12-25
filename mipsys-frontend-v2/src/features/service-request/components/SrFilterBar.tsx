'use client';

import React from 'react';
import { Plus, RotateCcw, Search, AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/src/components/ui/input';
import { Button } from '@/src/components/ui/button';
import { Label } from '@/src/components/ui/label';
import { Badge } from '@/src/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/src/components/ui/select';
import { useAuth } from '@/src/lib/auth-context';
import { cn } from '@/src/lib/utils';
import type { ServiceType } from '../types';

interface SrFilterBarProps {
  searchInput: string;
  onSearchInputChange: (v: string) => void;
  onSearch: (e: React.FormEvent) => void;
  serviceType: 'ALL' | ServiceType;
  onServiceTypeChange: (v: 'ALL' | ServiceType) => void;
  startDate: string;
  endDate: string;
  onStartDateChange: (v: string) => void;
  onEndDateChange: (v: string) => void;
  attentionOnly: boolean;
  onAttentionToggle: () => void;
  attentionCount?: number;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export const SrFilterBar = React.memo(function SrFilterBar({
  searchInput,
  onSearchInputChange,
  onSearch,
  serviceType,
  onServiceTypeChange,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  attentionOnly,
  onAttentionToggle,
  attentionCount,
  hasActiveFilters,
  onResetFilters,
}: SrFilterBarProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  return (
    <div className="space-y-4">
      <form
        onSubmit={onSearch}
        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3"
      >
        <div className="relative flex-1">
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--muted-foreground)]"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Cari service request"
            placeholder="Cari No. SR, pelanggan, model, atau serial..."
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            className="w-full h-12 pl-11 rounded-2xl"
          />
        </div>
        <Button
          type="submit"
          variant="secondary"
          className="h-12 px-5 rounded-2xl gap-2 text-xs font-black tracking-widest shrink-0"
        >
          <Search size={16} aria-hidden="true" />
          CARI
        </Button>
        {isAdmin && (
          <Button
            asChild
            className="bg-[var(--primary)] hover:bg-[var(--primary)]/90 h-12 px-6 rounded-2xl text-xs font-black tracking-widest text-[var(--primary-foreground)] hover:scale-[1.02] active:scale-[0.98] border-0 shrink-0"
          >
            <Link href="/service-request/new">
              <Plus size={18} strokeWidth={3} aria-hidden="true" />
              BUAT SR BARU
            </Link>
          </Button>
        )}
      </form>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label
            htmlFor="sr-service-type"
            className="micro-label text-[var(--muted-foreground)]"
          >
            Jenis Layanan
          </Label>
          <Select
            value={serviceType}
            onValueChange={(value) =>
              onServiceTypeChange(value as 'ALL' | ServiceType)
            }
          >
            <SelectTrigger
              id="sr-service-type"
              className="h-10 w-[170px] rounded-xl"
            >
              <SelectValue placeholder="Semua jenis" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua jenis</SelectItem>
              <SelectItem value="WARRANTY">Warranty</SelectItem>
              <SelectItem value="NON_WARRANTY">Non Warranty</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="sr-start-date"
            className="micro-label text-[var(--muted-foreground)]"
          >
            Dari Tanggal
          </Label>
          <Input
            id="sr-start-date"
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="h-10 w-[160px] rounded-xl"
          />
        </div>

        <div className="space-y-1.5">
          <Label
            htmlFor="sr-end-date"
            className="micro-label text-[var(--muted-foreground)]"
          >
            Sampai Tanggal
          </Label>
          <Input
            id="sr-end-date"
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="h-10 w-[160px] rounded-xl"
          />
        </div>

        <Button
          type="button"
          variant={attentionOnly ? 'default' : 'outline'}
          aria-pressed={attentionOnly}
          onClick={onAttentionToggle}
          className={cn(
            'h-10 rounded-xl gap-2 text-xs font-black tracking-wider',
            attentionOnly &&
              'bg-amber-600 text-white hover:bg-amber-700 border-0',
          )}
        >
          <AlertTriangle size={14} aria-hidden="true" />
          PERLU PERHATIAN
          {attentionCount !== undefined && attentionCount > 0 && (
            <Badge
              variant="secondary"
              className="h-4 px-1.5 text-[10px] tabular-nums"
            >
              {attentionCount}
            </Badge>
          )}
        </Button>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            onClick={onResetFilters}
            className="h-10 rounded-xl gap-2 text-xs font-black tracking-wider"
          >
            <RotateCcw size={14} aria-hidden="true" />
            RESET FILTER
          </Button>
        )}
      </div>
    </div>
  );
});
