import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline } from 'ionicons/icons';

@Component({
  selector: 'app-admin-pin-dialog',
  standalone: true,
  imports: [CommonModule, IonIcon],
  templateUrl: './admin-pin-dialog.component.html',
  styleUrls: ['./admin-pin-dialog.component.scss'],
})
export class AdminPinDialogComponent implements OnChanges, OnDestroy {
  @Input() isOpen = false;
  @Input() title = 'Confirmar acción';
  @Input() description = '';

  @Output() closed = new EventEmitter<void>();
  @Output() confirmed = new EventEmitter<void>();

  countdownSeconds = 5;

  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    addIcons({
      'alert-circle-outline': alertCircleOutline,
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['isOpen']) {
      return;
    }

    if (this.isOpen) {
      this.startCountdown();
      return;
    }

    this.clearCountdown();
  }

  ngOnDestroy(): void {
    this.clearCountdown();
  }

  handleSubmit(event: Event): void {
    event.preventDefault();

    if (this.countdownSeconds > 0) {
      return;
    }

    this.confirmed.emit();
    this.handleCancel();
  }

  handleCancel(): void {
    this.clearCountdown();
    this.closed.emit();
  }

  get isConfirmDisabled(): boolean {
    return this.countdownSeconds > 0;
  }

  private startCountdown(): void {
    this.clearCountdown();
    this.countdownSeconds = 5;

    this.countdownTimer = setInterval(() => {
      if (this.countdownSeconds <= 0) {
        this.clearCountdown();
        return;
      }

      this.countdownSeconds -= 1;
    }, 1000);
  }

  private clearCountdown(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }
}
