import { Injectable } from '@angular/core';
import { BehaviorSubject, fromEvent } from 'rxjs';

export type ScreenSize = 'mobile' | 'tablet' | 'desktop' | 'wide';
export type ScreenHeight = 'short' | 'regular' | 'tall';

export interface ScreenLayout {
  size: ScreenSize;
  height: ScreenHeight;
  isShort: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class ScreenSizeService {
  private readonly screenSizeSubject = new BehaviorSubject<ScreenSize>(this.detectScreenSize());
  private readonly screenLayoutSubject = new BehaviorSubject<ScreenLayout>(this.detectScreenLayout());
  readonly screenSize$ = this.screenSizeSubject.asObservable();
  readonly screenLayout$ = this.screenLayoutSubject.asObservable();

  constructor() {
    fromEvent(window, 'resize').subscribe(() => {
      this.screenSizeSubject.next(this.detectScreenSize());
      this.screenLayoutSubject.next(this.detectScreenLayout());
    });
  }

  current(): ScreenSize {
    return this.screenSizeSubject.value;
  }

  currentLayout(): ScreenLayout {
    return this.screenLayoutSubject.value;
  }

  private detectScreenSize(): ScreenSize {
    const width = window.innerWidth;
    if (width < 576) {
      return 'mobile';
    }
    if (width < 992) {
      return 'tablet';
    }
    if (width < 1400) {
      return 'desktop';
    }
    return 'wide';
  }

  private detectScreenHeight(): ScreenHeight {
    const height = window.innerHeight;
    if (height < 720) {
      return 'short';
    }
    if (height > 950) {
      return 'tall';
    }
    return 'regular';
  }

  private detectScreenLayout(): ScreenLayout {
    const size = this.detectScreenSize();
    const height = this.detectScreenHeight();
    return {
      size,
      height,
      isShort: height === 'short',
    };
  }
}
