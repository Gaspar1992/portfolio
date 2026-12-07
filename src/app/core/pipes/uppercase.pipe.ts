import { Pipe, type PipeTransform } from '@angular/core';

@Pipe({
  name: 'uppercase',
})
export class UpperCasePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return value ? value.toUpperCase() : '';
  }
}
