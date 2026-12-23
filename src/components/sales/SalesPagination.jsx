import React from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { Button } from '../ui/Button';

export default function SalesPagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(page => {
    // Mostrar solo páginas cercanas a la actual
    if (totalPages <= 7) return true;
    if (page === 1 || page === totalPages) return true;
    if (Math.abs(page - currentPage) <= 2) return true;
    return false;
  });

  return (
    <div className="flex flex-wrap justify-center items-center gap-2">
      <Button
        onClick={() => onPageChange(Math.max(currentPage - 1, 1))}
        disabled={currentPage === 1}
        variant="outline"
        size="sm"
        className="inline-flex items-center gap-1"
      >
        <ChevronLeftIcon className="w-4 h-4" />
        Anterior
      </Button>

      <div className="flex gap-1">
        {pages.map((page, index, array) => {
          // Agregar "..." cuando hay saltos
          const prevPage = array[index - 1];
          const showEllipsis = prevPage && page - prevPage > 1;

          return (
            <React.Fragment key={page}>
              {showEllipsis && (
                <span className="px-3 py-1 text-gray-500">...</span>
              )}
              <Button
                onClick={() => onPageChange(page)}
                variant={currentPage === page ? 'primary' : 'outline'}
                size="sm"
                className="min-w-[40px]"
              >
                {page}
              </Button>
            </React.Fragment>
          );
        })}
      </div>

      <Button
        onClick={() => onPageChange(Math.min(currentPage + 1, totalPages))}
        disabled={currentPage === totalPages}
        variant="outline"
        size="sm"
        className="inline-flex items-center gap-1"
      >
        Siguiente
        <ChevronRightIcon className="w-4 h-4" />
      </Button>
    </div>
  );
}
