package room

// Prediction-abuse windows, in frames at 60 Hz.
const (
	shortWindow = 10 * 60 // more than 10% predicted: warn
	longWindow  = 30 * 60 // more than 50% predicted: disconnect
)

type verdict uint8

const (
	verdictOK verdict = iota
	verdictWarn
	verdictKick
)

// predictionWindow counts predicted frames over the last 10 and 30 seconds. A window is
// judged only once it is full.
type predictionWindow struct {
	bits        [longWindow]bool
	n           int // frames seen
	short, long int // predicted frames in each window
	warned      int // value of n at the last warning
}

func (w *predictionWindow) add(predicted bool) verdict {
	i := w.n % longWindow
	if w.n >= longWindow && w.bits[i] {
		w.long--
	}
	if w.n >= shortWindow && w.bits[(w.n-shortWindow)%longWindow] {
		w.short--
	}
	w.bits[i] = predicted
	if predicted {
		w.short++
		w.long++
	}
	w.n++
	switch {
	case w.n >= longWindow && w.long*2 > longWindow:
		return verdictKick
	case w.n >= shortWindow && w.short*10 > shortWindow && (w.warned == 0 || w.n-w.warned >= shortWindow):
		w.warned = w.n
		return verdictWarn
	}
	return verdictOK
}
